/**
 * [LAYER: CORE]
 */
// [CORE LAYER] Orchestrator — coordinates domain models with infrastructure adapters

import { Avatar, createAvatar, isAvatar } from '../domain/models/Avatar';
import { QueueItem } from '../domain/models/Trait';
import { getPlanConfig, SubscriptionTier, CreditTxLog, createCreditTx, InvoiceItem } from '../domain/models/UserProfile';
import { createPlanCheckoutSession, createTopUpCheckoutSession } from '../infrastructure/billingApi';
import {
  EvolutionStage,
  EvolutionState,
  createEvolutionState,
} from '../domain/state-machines/EvolutionMachine';
import { validateAvatar } from '../domain/rules/AvatarValidation';
import {
  getAvatarDeletionIds,
  normalizeAvatarLineage,
} from '../domain/rules/CollectionLineage';
import { IStorageService } from '../infrastructure/contracts/IStorageService';
import { auth, db } from '../infrastructure/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { hasCompletedOnboarding } from '../infrastructure/userProfile';
import { createBatch, type BatchState } from '../infrastructure/batchApi';

const MAX_PROMPT_LENGTH = 4000;
const MAX_TRANSACTION_HISTORY = 500;
const MAX_INVOICE_HISTORY = 200;

export type LoadingState = 'idle' | 'generating' | 'editing' | 'batching' | 'error';

export interface BatchProgress {
  current: number;
  total: number;
}

export interface AvatarStudioState {
  avatars: Avatar[];
  selectedAvatarId: string | null;
  loadingState: LoadingState;
  error: string | null;
  queue: QueueItem[];
  batchProgress: BatchProgress | null;
  activeBatchId: string | null;
  activeBatchParentId: string | null;
  activeBatchCollectionId: string | null;
  creditsRemaining: number;
  creditsLimit: number;
  tier: SubscriptionTier;
  selectedModel: string;
  evolution: EvolutionState;
  transactions: CreditTxLog[];
  invoices: InvoiceItem[];
}

export function createInitialState(): AvatarStudioState {
  return {
    avatars: [],
    selectedAvatarId: null,
    loadingState: 'idle',
    error: null,
    queue: [],
    batchProgress: null,
    activeBatchId: null,
    activeBatchParentId: null,
    activeBatchCollectionId: null,
    creditsRemaining: 0,
    creditsLimit: 0,
    tier: 'free',
    selectedModel: 'google/nano-banana-2',
    evolution: createEvolutionState(EvolutionStage.CONCEPT),
    transactions: [],
    invoices: [],
  };
}

export class AvatarStudioOrchestrator {
  constructor(
    private storageService: IStorageService
  ) {}

  private _state: AvatarStudioState = createInitialState();
  private _listeners: Array<() => void> = [];
  private _activeAvatarSaves = new Set<string>();
  private _queuedAvatarSaves = new Set<string>();
  private _failedAvatarSaves = new Set<string>();

  get state(): AvatarStudioState {
    return this._state;
  }

  subscribe(listener: () => void): () => void {
    this._listeners.push(listener);
    return () => {
      this._listeners = this._listeners.filter((l) => l !== listener);
    };
  }

  private notify(): void {
    this._listeners.forEach((l) => l());
  }

  private setState(partial: Partial<AvatarStudioState>): void {
    this._state = { ...this._state, ...partial };
    this.notify();
  }

  private compactPrompt(value: unknown): string {
    return typeof value === 'string' ? value.trim().slice(0, MAX_PROMPT_LENGTH) : '';
  }

  private compactQueueItems(items: QueueItem[]): QueueItem[] {
    const maxBatch = this.maxBatchSize;
    return items
      .slice(0, maxBatch)
      .map((item) => {
        const prompt = this.compactPrompt(item.prompt);
        const label = this.compactPrompt(item.label).slice(0, 240) || prompt.slice(0, 80);
        return {
          ...item,
          prompt,
          label,
        };
      })
      .filter((item) => item.prompt.length > 0);
  }

  private compactTransactions(transactions: CreditTxLog[]): CreditTxLog[] {
    return transactions.slice(0, MAX_TRANSACTION_HISTORY);
  }

  private compactInvoices(invoices: InvoiceItem[]): InvoiceItem[] {
    return invoices.slice(0, MAX_INVOICE_HISTORY);
  }

  get selectedAvatar(): Avatar | undefined {
    return this._state.avatars.find(
      (a) => a.id === this._state.selectedAvatarId
    );
  }

  get storageLimit(): number {
    return getPlanConfig(this._state.tier).storageLimit;
  }

  get maxBatchSize(): number {
    return getPlanConfig(this._state.tier).maxBatchSize;
  }

  // --- SaaS Storage & Upgrade Methods ---

  async saveSaaSToStorage(): Promise<void> {
    const user = auth.currentUser;
    if (!user) return;

    const persistedData = {
      transactions: this.compactTransactions(this._state.transactions),
      invoices: this.compactInvoices(this._state.invoices),
      selectedModel: this._state.selectedModel,
    };

    try {
      await setDoc(doc(db, 'users', user.uid), persistedData, { merge: true });
    } catch (e) {
      console.warn('Failed to save SaaS state to Firestore:', e);
    }
  }

  async hydrateSaaS(): Promise<void> {
    const user = auth.currentUser;
    if (!user) {
      this.setState({
        creditsRemaining: 0,
        creditsLimit: 0,
        tier: 'free',
        transactions: [],
        invoices: [],
      });
      return;
    }

    try {
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const parsed = userDoc.data();
        if (parsed?.subscription) {
          const sub = parsed.subscription;
          this.setState({
            tier: sub.tier || 'free',
            creditsRemaining: typeof sub.creditsRemaining === 'number' ? sub.creditsRemaining : 0,
            creditsLimit: typeof sub.creditsLimit === 'number' ? sub.creditsLimit : 50,
            transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
            invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
            selectedModel: parsed.selectedModel || 'google/nano-banana-2',
          });
          return;
        }
      }

      this.setState({
        creditsRemaining: 0,
        creditsLimit: 0,
        tier: 'free',
        transactions: [],
        invoices: [],
      });
    } catch (e) {
      console.warn('Failed to hydrate SaaS data from Firestore:', e);
    }
  }

  async syncFromFirestore(): Promise<void> {
    await this.hydrateSaaS();
  }

  async changePlan(tier: SubscriptionTier): Promise<void> {
    if (!auth.currentUser) {
      this.setState({
        loadingState: 'error',
        error: 'Sign in to manage your subscription.',
      });
      return;
    }

    if (tier === this._state.tier) {
      return;
    }

    try {
      this.setState({ loadingState: 'idle', error: null });
      const checkoutUrl = await createPlanCheckoutSession(tier);
      window.location.href = checkoutUrl;
    } catch (error) {
      this.setState({
        loadingState: 'error',
        error: error instanceof Error ? error.message : 'Unable to start plan checkout.',
      });
    }
  }

  async topUpCredits(amount: number, costDollars: number): Promise<void> {
    if (!auth.currentUser) {
      this.setState({
        loadingState: 'error',
        error: 'Sign in to purchase credits.',
      });
      return;
    }

    if (amount <= 0) {
      return;
    }

    try {
      this.setState({ loadingState: 'idle', error: null });
      const amountCents = Math.max(100, Math.round(costDollars * 100));
      const checkoutUrl = await createTopUpCheckoutSession(amount, amountCents);
      window.location.href = checkoutUrl;
    } catch (error) {
      this.setState({
        loadingState: 'error',
        error: error instanceof Error ? error.message : 'Unable to start credit checkout.',
      });
    }
  }

  resetToDefaults(): void {
    window.location.reload();
  }

  private getCreditCost(type: 'generation' | 'edit'): number {
    return type === 'edit' ? 2 : this._state.selectedModel === 'google/nano-banana-2-hd' ? 20 : 10;
  }

  private async wait(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private assertValidAvatar(avatar: Avatar): void {
    const validation = validateAvatar(avatar, this._state.avatars);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }
  }

  private resolveBatchAvatarLineage(job: {
    parentJobId?: string | null;
    collectionId?: string | null;
  }): { parentId?: string; collectionId?: string } {
    const avatarById = new Map(this._state.avatars.map((avatar) => [avatar.id, avatar]));

    let parentId = job.parentJobId ?? this._state.activeBatchParentId ?? undefined;
    let collectionId =
      job.collectionId ?? this._state.activeBatchCollectionId ?? undefined;

    if (parentId) {
      const parent = avatarById.get(parentId);
      if (parent) {
        collectionId = collectionId ?? parent.collectionId;
      }
    } else if (this._state.activeBatchParentId) {
      const parent = avatarById.get(this._state.activeBatchParentId);
      if (parent) {
        parentId = this._state.activeBatchParentId;
        collectionId = collectionId ?? parent.collectionId;
      }
    }

    return {
      ...(parentId ? { parentId } : {}),
      ...(collectionId ? { collectionId } : {}),
    };
  }

  private patchParentCollectionId(
    avatars: Avatar[],
    parentId: string,
    collectionId: string
  ): Avatar[] {
    const parentIndex = avatars.findIndex((avatar) => avatar.id === parentId);
    if (parentIndex < 0) return avatars;

    const parent = avatars[parentIndex];
    if (parent.collectionId === collectionId) return avatars;

    const next = [...avatars];
    next[parentIndex] = { ...parent, collectionId };
    return next;
  }

  private async persistAvatar(avatar: Avatar): Promise<void> {
    this.assertValidAvatar(avatar);
    await this.storageService.saveAvatar(avatar);
  }

  private saveGeneratedAvatarAutomatically(avatarId: string): void {
    this.saveAvatarAutomatically(avatarId);
  }

  private saveAvatarAutomatically(avatarId: string): void {
    this._failedAvatarSaves.delete(avatarId);
    this._queuedAvatarSaves.add(avatarId);

    if (this._activeAvatarSaves.has(avatarId)) {
      return;
    }

    void this.flushAvatarSaveQueue(avatarId).catch((error) => {
      this._failedAvatarSaves.add(avatarId);
      console.warn(`Failed to auto-save avatar ${avatarId}:`, error);
    });
  }

  private async flushAvatarSaveQueue(avatarId: string): Promise<void> {
    this._activeAvatarSaves.add(avatarId);

    try {
      while (this._queuedAvatarSaves.has(avatarId)) {
        this._queuedAvatarSaves.delete(avatarId);
        await this.persistLatestAvatarWithRetry(avatarId);
      }
    } finally {
      this._activeAvatarSaves.delete(avatarId);
    }
  }

  private async waitForAvatarSaveToFinish(avatarId: string): Promise<void> {
    while (this._activeAvatarSaves.has(avatarId)) {
      await this.wait(50);
    }
  }

  private async waitForAvatarSavesToFinish(avatarIds: string[]): Promise<void> {
    await Promise.all(avatarIds.map((avatarId) => this.waitForAvatarSaveToFinish(avatarId)));
  }

  private hasPendingAvatarSave(avatarId: string): boolean {
    return (
      this._activeAvatarSaves.has(avatarId) ||
      this._queuedAvatarSaves.has(avatarId) ||
      this._failedAvatarSaves.has(avatarId)
    );
  }

  private mergeSavedAvatarsWithPending(savedAvatars: Avatar[]): Avatar[] {
    const savedIds = new Set(savedAvatars.map((avatar) => avatar.id));
    const pendingLocalAvatars = this._state.avatars.filter((avatar) =>
      this.hasPendingAvatarSave(avatar.id)
    );
    const pendingLocalById = new Map(pendingLocalAvatars.map((avatar) => [avatar.id, avatar]));
    const pendingOnly = pendingLocalAvatars.filter((avatar) => !savedIds.has(avatar.id));

    return normalizeAvatarLineage([
      ...pendingOnly,
      ...savedAvatars.map((avatar) => pendingLocalById.get(avatar.id) ?? avatar),
    ]);
  }

  private async persistLatestAvatarWithRetry(avatarId: string): Promise<void> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= 3; attempt++) {
      const latestAvatar = this._state.avatars.find((avatar) => avatar.id === avatarId);
      if (!latestAvatar) return;

      try {
        await this.persistAvatar(latestAvatar);
        this._failedAvatarSaves.delete(avatarId);
        return;
      } catch (error) {
        lastError = error;
        if (attempt < 3) {
          await this.wait(500 * attempt);
        }
      }
    }

    throw lastError;
  }

  async flushPendingAvatarSaves(): Promise<void> {
    const retryAvatarIds = [...this._failedAvatarSaves].filter((avatarId) =>
      this._state.avatars.some((avatar) => avatar.id === avatarId)
    );

    retryAvatarIds.forEach((avatarId) => this.saveAvatarAutomatically(avatarId));

    const pendingAvatarIds = [
      ...new Set([...this._activeAvatarSaves, ...this._queuedAvatarSaves]),
    ];

    await this.waitForAvatarSavesToFinish(pendingAvatarIds);
  }

  // --- Avatar Operations ---

  private requireSignedIn(): boolean {
    if (!auth.currentUser) {
      this.setState({
        loadingState: 'error',
        error: 'Sign in and complete onboarding before generating avatars.',
      });
      return false;
    }
    return true;
  }

  private async requireOnboarded(): Promise<boolean> {
    if (!this.requireSignedIn()) return false;

    const onboarded = await hasCompletedOnboarding(auth.currentUser!);
    if (!onboarded) {
      this.setState({
        loadingState: 'error',
        error: 'Complete onboarding before generating avatars.',
      });
      return false;
    }

    return true;
  }

  async generate(prompt: string, referenceImage?: string): Promise<void> {
    const normalizedPrompt = this.compactPrompt(prompt);
    if (!normalizedPrompt) return;
    if (!(await this.requireOnboarded())) return;

    const { tier, selectedModel: model, creditsRemaining, avatars } = this._state;

    // Model restriction check
    if (model === 'google/nano-banana-2-hd' && tier === 'free') {
      this.setState({
        loadingState: 'error',
        error: 'HD Image Generation model is locked on the Free plan. Switch back to google/nano-banana-2 or upgrade.',
      });
      return;
    }

    // Storage limit check
    const storageLimit = this.storageLimit;
    if (avatars.length >= storageLimit) {
      this.setState({
        loadingState: 'error',
        error: `Storage capacity reached (${storageLimit} avatars). Delete avatars or upgrade.`,
      });
      return;
    }

    // Credits check
    const creditCost = this.getCreditCost('generation');
    if (creditsRemaining < creditCost) {
      this.setState({
        loadingState: 'error',
        error: `Insufficient credits. Generation requires ${creditCost} credits (balance: ${creditsRemaining}).`,
      });
      return;
    }

    this.setState({ loadingState: 'generating', error: null });

    try {
      const batch = await createBatch(
        [
          {
            prompt: normalizedPrompt,
            model,
          },
        ],
        referenceImage ? { referenceImage } : {}
      );
      this.setState({
        loadingState: 'batching',
        activeBatchId: batch.id,
        activeBatchParentId: null,
        activeBatchCollectionId: null,
        batchProgress: { current: batch.completedJobs + batch.failedJobs + batch.cancelledJobs, total: batch.totalJobs },
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Generation failed',
      });
    }
  }

  async edit(instruction: string): Promise<void> {
    const normalizedInstruction = this.compactPrompt(instruction);
    const { selectedAvatar } = this;
    if (!selectedAvatar || !normalizedInstruction) return;
    if (!(await this.requireOnboarded())) return;

    const { creditsRemaining, avatars } = this._state;
    const storageLimit = this.storageLimit;

    if (avatars.length >= storageLimit) {
      this.setState({
        loadingState: 'error',
        error: `Storage capacity reached (${storageLimit} avatars). Delete items or upgrade.`,
      });
      return;
    }

    const editCost = this.getCreditCost('edit');
    if (creditsRemaining < editCost) {
      this.setState({
        loadingState: 'error',
        error: `Insufficient credits. Editing costs ${editCost} credits (balance: ${creditsRemaining}).`,
      });
      return;
    }

    this.setState({ loadingState: 'editing', error: null });

    try {
      const batch = await createBatch(
        [
          {
            prompt: normalizedInstruction,
            model: this._state.selectedModel,
          },
        ],
        { referenceImage: selectedAvatar.imageData }
      );
      this.setState({
        loadingState: 'batching',
        activeBatchId: batch.id,
        activeBatchParentId: selectedAvatar.id,
        activeBatchCollectionId: selectedAvatar.collectionId ?? null,
        batchProgress: { current: batch.completedJobs + batch.failedJobs + batch.cancelledJobs, total: batch.totalJobs },
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Edit failed',
      });
    }
  }

  async generateBatch(items: { prompt: string; referenceImage?: string }[]): Promise<void> {
    const batchItems = (items || [])
      .map((item) => ({
        prompt: this.compactPrompt(item.prompt),
        referenceImage: item.referenceImage,
      }))
      .filter((item) => item.prompt.length > 0);
    if (batchItems.length === 0) return;
    if (!(await this.requireOnboarded())) return;

    const { tier, selectedModel: model, creditsRemaining, avatars } = this._state;

    if (model === 'google/nano-banana-2-hd' && tier === 'free') {
      this.setState({
        loadingState: 'error',
        error: 'HD Image Generation model is locked on the Free plan.',
      });
      return;
    }

    const storageLimit = this.storageLimit;
    if (avatars.length + batchItems.length > storageLimit) {
      this.setState({
        loadingState: 'error',
        error: `Batch size exceeds storage capacity. Available slots: ${storageLimit - avatars.length}.`,
      });
      return;
    }

    const maxBatch = this.maxBatchSize;
    if (batchItems.length > maxBatch) {
      this.setState({
        loadingState: 'error',
        error: `Batch size of ${batchItems.length} exceeds the max batch cap of ${maxBatch} for your tier.`,
      });
      return;
    }

    const costPerItem = this.getCreditCost('generation');
    const totalCost = batchItems.length * costPerItem;
    if (creditsRemaining < totalCost) {
      this.setState({
        loadingState: 'error',
        error: `Insufficient credits. Batch requires ${totalCost} credits (balance: ${creditsRemaining}).`,
      });
      return;
    }

    this.setState({
      loadingState: 'batching',
      error: null,
      batchProgress: { current: 0, total: batchItems.length },
    });

    try {
      const batch = await createBatch(
        batchItems.map((item) => ({
          prompt: item.prompt,
          model,
          ...(item.referenceImage ? { referenceImage: item.referenceImage } : {}),
        }))
      );
      this.setState({
        activeBatchId: batch.id,
        activeBatchParentId: null,
        activeBatchCollectionId: null,
        batchProgress: { current: batch.completedJobs + batch.failedJobs + batch.cancelledJobs, total: batch.totalJobs },
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Batch generation failed',
        batchProgress: null,
        activeBatchId: null,
        activeBatchParentId: null,
        activeBatchCollectionId: null,
      });
    }
  }

  async runBatch(): Promise<void> {
    const queue = this.compactQueueItems(this._state.queue);
    const selectedAvatar = this.selectedAvatar;
    if (queue.length === 0 || !selectedAvatar) return;
    if (!(await this.requireOnboarded())) return;

    const { tier, selectedModel: model, creditsRemaining, avatars } = this._state;

    const storageLimit = this.storageLimit;
    if (avatars.length + queue.length > storageLimit) {
      this.setState({
        loadingState: 'error',
        error: `Batch sequence exceeds storage limit. Available slots: ${storageLimit - avatars.length}.`,
      });
      return;
    }

    const costPerItem = this.getCreditCost('edit');
    const totalCost = queue.length * costPerItem;
    if (creditsRemaining < totalCost) {
      this.setState({
        loadingState: 'error',
        error: `Insufficient credits. Queue processing requires ${totalCost} credits (balance: ${creditsRemaining}).`,
      });
      return;
    }

    this.setState({
      loadingState: 'batching',
      queue: [],
      batchProgress: { current: 0, total: queue.length },
    });

    const sourceImageData = selectedAvatar.imageData;
    const parentId = selectedAvatar.id;

    try {
      const batch = await createBatch(
        queue.map((item) => ({
          prompt: item.prompt,
          model,
        })),
        { referenceImage: sourceImageData }
      );
      this.setState({
        activeBatchId: batch.id,
        activeBatchParentId: parentId,
        activeBatchCollectionId: selectedAvatar.collectionId ?? null,
        batchProgress: { current: batch.completedJobs + batch.failedJobs + batch.cancelledJobs, total: batch.totalJobs },
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Batch sequence failed',
        batchProgress: null,
        activeBatchId: null,
        activeBatchParentId: null,
        activeBatchCollectionId: null,
      });
    }
  }

  acceptBatchAvatar(job: {
    jobId: string;
    imageUrl: string;
    prompt?: string;
    parentJobId?: string | null;
    collectionId?: string | null;
  }): void {
    if (!job.jobId || !job.imageUrl) return;
    if (this._state.avatars.some((avatar) => avatar.id === job.jobId)) {
      return;
    }

    const lineage = this.resolveBatchAvatarLineage(job);
    const newAvatar = createAvatar({
      id: job.jobId,
      imageData: job.imageUrl,
      prompt: this.compactPrompt(job.prompt) || 'Queued avatar result',
      ...lineage,
    });

    let avatars = [newAvatar, ...this._state.avatars];
    if (lineage.parentId && lineage.collectionId) {
      avatars = this.patchParentCollectionId(avatars, lineage.parentId, lineage.collectionId);
    }

    const nextCollectionId = lineage.collectionId ?? this._state.activeBatchCollectionId;

    this.setState({
      avatars: normalizeAvatarLineage(avatars),
      selectedAvatarId: newAvatar.id,
      activeBatchCollectionId: nextCollectionId ?? null,
    });

    this.saveGeneratedAvatarAutomatically(newAvatar.id);
    if (lineage.parentId && lineage.collectionId) {
      this.saveAvatarAutomatically(lineage.parentId);
    }
  }

  finishActiveBatch(batch?: BatchState): void {
    if (batch && batch.id !== this._state.activeBatchId) return;

    const completed = batch?.completedJobs ?? 0;
    const costPerItem = this.getCreditCost(this._state.activeBatchParentId ? 'edit' : 'generation');
    const tx =
      completed > 0
        ? createCreditTx({
            id: `tx-batch-${Math.random().toString(36).slice(2, 9)}`,
            type: 'batch',
            creditsDeducted: completed * costPerItem,
            details: `Backend queue completed: ${completed} avatar${completed === 1 ? '' : 's'} processed`,
          })
        : null;

    this.setState({
      loadingState: 'idle',
      batchProgress: null,
      activeBatchId: null,
      activeBatchParentId: null,
      activeBatchCollectionId: null,
      ...(tx ? { transactions: this.compactTransactions([tx, ...this._state.transactions]) } : {}),
    });
    this.saveSaaSToStorage();
  }

  // --- State Helpers ---

  selectAvatar(id: string): void {
    this.setState({ selectedAvatarId: id });
  }

  async deleteAvatar(id: string): Promise<void> {
    const previousAvatars = this._state.avatars;
    const previousSelectedAvatarId = this._state.selectedAvatarId;
    const idsToDelete = getAvatarDeletionIds(previousAvatars, id);

    idsToDelete.forEach((avatarId) => {
      this._queuedAvatarSaves.delete(avatarId);
      this._failedAvatarSaves.delete(avatarId);
    });

    const deleteSet = new Set(idsToDelete);
    const remaining = previousAvatars.filter((avatar) => !deleteSet.has(avatar.id));
    const selectionCleared =
      previousSelectedAvatarId && deleteSet.has(previousSelectedAvatarId);

    this.setState({
      avatars: remaining,
      selectedAvatarId: selectionCleared ? null : previousSelectedAvatarId,
    });

    try {
      await this.waitForAvatarSavesToFinish(idsToDelete);
      await Promise.all(idsToDelete.map((avatarId) => this.storageService.deleteAvatar(avatarId)));
    } catch (error) {
      this.setState({
        avatars: previousAvatars,
        selectedAvatarId: previousSelectedAvatarId,
        loadingState: 'error',
        error: error instanceof Error ? error.message : 'Unable to delete avatar.',
      });
    }
  }

  async updateAvatar(updated: Avatar): Promise<void> {
    this.assertValidAvatar(updated);
    this.setState({
      avatars: normalizeAvatarLineage(
        this._state.avatars.map((a) => (a.id === updated.id ? updated : a))
      ),
    });
    this.saveAvatarAutomatically(updated.id);
  }

  async deleteAll(): Promise<void> {
    const previousAvatars = this._state.avatars;
    const previousSelectedAvatarId = this._state.selectedAvatarId;
    const previousQueue = this._state.queue;
    const pendingAvatarIds = [
      ...new Set([...this._activeAvatarSaves, ...this._queuedAvatarSaves, ...this._failedAvatarSaves]),
    ];

    this._queuedAvatarSaves.clear();
    this._failedAvatarSaves.clear();
    this.setState({ avatars: [], selectedAvatarId: null, queue: [] });

    try {
      await this.waitForAvatarSavesToFinish(pendingAvatarIds);
      this._failedAvatarSaves.clear();
      await this.storageService.clearStore();
    } catch (error) {
      this.setState({
        avatars: previousAvatars,
        selectedAvatarId: previousSelectedAvatarId,
        queue: previousQueue,
        loadingState: 'error',
        error: error instanceof Error ? error.message : 'Unable to clear avatars.',
      });
    }
  }

  dismissError(): void {
    this.setState({ error: null });
  }

  addTraitToQueue(item: QueueItem): void {
    this.setState({ queue: this.compactQueueItems([...this._state.queue, item]) });
  }

  addTextToQueue(text: string): void {
    const prompt = this.compactPrompt(text);
    if (!prompt) return;
    this.setState({
      queue: this.compactQueueItems([
        ...this._state.queue,
        { id: crypto.randomUUID(), type: 'text', label: prompt, prompt, icon: '✏️' },
      ]),
    });
  }

  removeQueueItem(id: string): void {
    this.setState({
      queue: this._state.queue.filter((item) => item.id !== id),
    });
  }

  setQueue(items: QueueItem[]): void {
    this.setState({ queue: this.compactQueueItems(items) });
  }

  clearQueue(): void {
    this.setState({ queue: [] });
  }

  setModel(model: string): void {
    this.setState({ selectedModel: model });
  }

  async hydrate(savedAvatars: Avatar[]): Promise<void> {
    this.setState({ avatars: this.mergeSavedAvatarsWithPending(savedAvatars) });
  }

  setCredits(remaining: number, limit: number, tier: SubscriptionTier): void {
    this.setState({ creditsRemaining: remaining, creditsLimit: limit, tier });
  }
}
