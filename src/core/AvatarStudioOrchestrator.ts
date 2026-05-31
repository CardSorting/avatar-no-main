/**
 * [LAYER: CORE]
 */
// [CORE LAYER] Orchestrator — coordinates domain models with infrastructure adapters

import { Avatar, createAvatar, isAvatar } from '../domain/models/Avatar';
import { QueueItem } from '../domain/models/Trait';
import {
  SubscriptionTier,
  CreditTxLog,
  getPlanConfig,
  createCreditTx,
  createInvoice,
} from '../domain/models/UserProfile';
import {
  EvolutionStage,
  EvolutionState,
  createEvolutionState,
  transitionEvolution,
} from '../domain/state-machines/EvolutionMachine';
import { validateAvatar } from '../domain/rules/AvatarValidation';
import { IAiService } from '../infrastructure/contracts/IAiService';
import { IStorageService } from '../infrastructure/contracts/IStorageService';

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
  creditsRemaining: number;
  creditsLimit: number;
  tier: SubscriptionTier;
  selectedModel: string;
  evolution: EvolutionState;
}

export function createInitialState(): AvatarStudioState {
  return {
    avatars: [],
    selectedAvatarId: null,
    loadingState: 'idle',
    error: null,
    queue: [],
    batchProgress: null,
    creditsRemaining: 30,
    creditsLimit: 50,
    tier: 'free',
    selectedModel: 'gemini-2.5-flash-image',
    evolution: createEvolutionState(EvolutionStage.CONCEPT),
  };
}

export class AvatarStudioOrchestrator {
  constructor(
    private aiService: IAiService,
    private storageService: IStorageService
  ) {}

  private _state: AvatarStudioState = createInitialState();
  private _listeners: Array<() => void> = [];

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

  // --- Credit Management ---

  private getCreditCost(type: 'generation' | 'edit'): number {
    return type === 'edit' ? 2 : this._state.selectedModel === 'gemini-3.1-flash-image' ? 20 : 10;
  }

  private deductCredits(amount: number, tx?: CreditTxLog): void {
    const newRemaining = Math.max(0, this._state.creditsRemaining - amount);
    this.setState({ creditsRemaining: newRemaining });
  }

  // --- Avatar Operations ---

  async generate(prompt: string, referenceImage?: string): Promise<void> {
    if (!prompt.trim()) return;

    const { tier, selectedModel: model, creditsRemaining, avatars } = this._state;

    // Model restriction check
    if (model === 'gemini-3.1-flash-image' && tier === 'free') {
      this.setState({
        loadingState: 'error',
        error: 'HD Image Generation model is locked on the Free plan. Switch back to gemini-2.5-flash-image or upgrade.',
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
      const imageData = await this.aiService.generateAvatar(prompt, referenceImage, model);
      const newAvatar = createAvatar({
        id: crypto.randomUUID(),
        imageData,
        prompt,
      });

      await this.storageService.saveAvatar(newAvatar);
      this.deductCredits(creditCost);

      this.setState({
        loadingState: 'idle',
        avatars: [newAvatar, ...this._state.avatars],
        selectedAvatarId: newAvatar.id,
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Generation failed',
      });
    }
  }

  async edit(instruction: string): Promise<void> {
    const { selectedAvatar } = this;
    if (!selectedAvatar || !instruction.trim()) return;

    const { creditsRemaining, avatars, tier } = this._state;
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
      const imageData = await this.aiService.editAvatar(
        selectedAvatar.imageData,
        instruction,
        this._state.selectedModel
      );

      const newAvatar = createAvatar({
        id: crypto.randomUUID(),
        imageData,
        prompt: instruction,
        parentId: selectedAvatar.id,
      });

      await this.storageService.saveAvatar(newAvatar);
      this.deductCredits(editCost);

      this.setState({
        loadingState: 'idle',
        avatars: [newAvatar, ...this._state.avatars],
        selectedAvatarId: newAvatar.id,
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Edit failed',
      });
    }
  }

  async generateBatch(items: { prompt: string; referenceImage?: string }[]): Promise<void> {
    if (!items || items.length === 0) return;

    const { tier, selectedModel: model, creditsRemaining, avatars } = this._state;

    if (model === 'gemini-3.1-flash-image' && tier === 'free') {
      this.setState({
        loadingState: 'error',
        error: 'HD Image Generation model is locked on the Free plan.',
      });
      return;
    }

    const storageLimit = this.storageLimit;
    if (avatars.length + items.length > storageLimit) {
      this.setState({
        loadingState: 'error',
        error: `Batch size exceeds storage capacity. Available slots: ${storageLimit - avatars.length}.`,
      });
      return;
    }

    const maxBatch = this.maxBatchSize;
    if (items.length > maxBatch) {
      this.setState({
        loadingState: 'error',
        error: `Batch size of ${items.length} exceeds the max batch cap of ${maxBatch} for your tier.`,
      });
      return;
    }

    const costPerItem = this.getCreditCost('generation');
    const totalCost = items.length * costPerItem;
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
      batchProgress: { current: 0, total: items.length },
    });

    try {
      let successes = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.prompt) continue;

        this.setState({
          batchProgress: { current: i + 1, total: items.length },
        });

        if (i > 0) await new Promise((r) => setTimeout(r, 6000));

        const imageData = await this.aiService.generateAvatar(
          item.prompt,
          item.referenceImage,
          model
        );

        const newAvatar = createAvatar({
          id: crypto.randomUUID(),
          imageData,
          prompt: item.prompt,
        });

        await this.storageService.saveAvatar(newAvatar);

        this.setState({
          avatars: [newAvatar, ...this._state.avatars],
          selectedAvatarId: newAvatar.id,
        });
        successes++;
      }

      const deductedCost = successes * costPerItem;
      this.deductCredits(deductedCost);
      this.setState({
        loadingState: 'idle',
        batchProgress: null,
        queue: [],
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Batch generation failed',
      });
    }
  }

  async runBatch(): Promise<void> {
    const { queue } = this._state;
    const selectedAvatar = this.selectedAvatar;
    if (queue.length === 0 || !selectedAvatar) return;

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
      batchProgress: { current: 0, total: queue.length },
    });

    const sourceImageData = selectedAvatar.imageData;
    const parentId = selectedAvatar.id;

    try {
      let successes = 0;
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        this.setState({
          batchProgress: { current: i + 1, total: queue.length },
        });

        if (i > 0) await new Promise((r) => setTimeout(r, 6000));

        const newImageData = await this.aiService.editAvatar(
          sourceImageData,
          item.prompt,
          model
        );

        const newAvatar = createAvatar({
          id: crypto.randomUUID(),
          imageData: newImageData,
          prompt: item.prompt,
          parentId,
        });

        await this.storageService.saveAvatar(newAvatar);

        this.setState({
          avatars: [newAvatar, ...this._state.avatars],
          selectedAvatarId: newAvatar.id,
        });
        successes++;
      }

      const finalCost = successes * costPerItem;
      this.deductCredits(finalCost);
      this.setState({
        loadingState: 'idle',
        batchProgress: null,
        queue: [],
      });
    } catch (error: any) {
      this.setState({
        loadingState: 'error',
        error: error.message || 'Batch sequence failed',
      });
    }
  }

  // --- State Helpers ---

  selectAvatar(id: string): void {
    this.setState({ selectedAvatarId: id });
  }

  async deleteAvatar(id: string): Promise<void> {
    try {
      await this.storageService.deleteAvatar(id);
    } catch {
      // proceed even if storage fails
    }
    const remaining = this._state.avatars.filter((a) => a.id !== id);
    this.setState({
      avatars: remaining,
      selectedAvatarId:
        this._state.selectedAvatarId === id ? null : this._state.selectedAvatarId,
    });
  }

  async updateAvatar(updated: Avatar): Promise<void> {
    await this.storageService.saveAvatar(updated);
    this.setState({
      avatars: this._state.avatars.map((a) =>
        a.id === updated.id ? updated : a
      ),
    });
  }

  async deleteAll(): Promise<void> {
    await this.storageService.clearStore();
    this.setState({ avatars: [], selectedAvatarId: null, queue: [] });
  }

  dismissError(): void {
    this.setState({ error: null });
  }

  addTraitToQueue(item: QueueItem): void {
    this.setState({ queue: [...this._state.queue, item] });
  }

  addTextToQueue(text: string): void {
    this.setState({
      queue: [
        ...this._state.queue,
        { id: crypto.randomUUID(), type: 'text', label: text, prompt: text, icon: '✏️' },
      ],
    });
  }

  removeQueueItem(id: string): void {
    this.setState({
      queue: this._state.queue.filter((item) => item.id !== id),
    });
  }

  setQueue(items: QueueItem[]): void {
    this.setState({ queue: items });
  }

  clearQueue(): void {
    this.setState({ queue: [] });
  }

  setModel(model: string): void {
    this.setState({ selectedModel: model });
  }

  async hydrate(savedAvatars: Avatar[]): Promise<void> {
    if (savedAvatars.length > 0) {
      this.setState({ avatars: savedAvatars });
    }
  }

  setCredits(remaining: number, limit: number, tier: SubscriptionTier): void {
    this.setState({ creditsRemaining: remaining, creditsLimit: limit, tier });
  }
}