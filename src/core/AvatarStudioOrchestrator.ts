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
  InvoiceItem,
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
    creditsRemaining: 30,
    creditsLimit: 50,
    tier: 'free',
    selectedModel: 'google/nano-banana-2',
    evolution: createEvolutionState(EvolutionStage.CONCEPT),
    transactions: [],
    invoices: [],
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

  // --- SaaS Storage & Upgrade Methods ---

  saveSaaSToStorage(): void {
    try {
      const saasData = {
        subscription: {
          tier: this._state.tier,
          planName: getPlanConfig(this._state.tier).planName,
          creditsRemaining: this._state.creditsRemaining,
          creditsLimit: this._state.creditsLimit,
          priceMonthly: getPlanConfig(this._state.tier).priceMonthly,
          status: 'active',
          expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
          autoRenew: true
        },
        transactions: this._state.transactions,
        invoices: this._state.invoices,
        selectedModel: this._state.selectedModel
      };
      localStorage.setItem('nanobanana_saas_data', JSON.stringify(saasData));
    } catch (e) {
      console.warn('Failed to save SaaS state to localStorage:', e);
    }
  }

  hydrateSaaS(): void {
    try {
      const cached = localStorage.getItem('nanobanana_saas_data');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.subscription && Array.isArray(parsed.transactions)) {
          const sub = parsed.subscription;
          this.setState({
            tier: sub.tier || 'free',
            creditsRemaining: typeof sub.creditsRemaining === 'number' ? sub.creditsRemaining : 30,
            creditsLimit: typeof sub.creditsLimit === 'number' ? sub.creditsLimit : 50,
            transactions: parsed.transactions || [],
            invoices: parsed.invoices || [],
            selectedModel: parsed.selectedModel || 'google/nano-banana-2'
          });
          return;
        }
      }

      const workspaceSession = localStorage.getItem('galx_workspace_session');
      if (workspaceSession) {
        const parsed = JSON.parse(workspaceSession);
        if (parsed && parsed.tier) {
          const config = getPlanConfig(parsed.tier);
          this.setState({
            tier: parsed.tier,
            creditsLimit: config.creditsLimit,
            creditsRemaining: config.creditsLimit,
            transactions: [
              {
                id: 'tx-init-welcome',
                timestamp: Date.now(),
                type: 'upgrade',
                creditsDeducted: -config.creditsLimit,
                details: `Welcome Bonus: ${config.planName} Credits package`,
                status: 'success'
              }
            ],
            invoices: [
              {
                id: 'inv-init-signup',
                date: Date.now(),
                amount: config.priceMonthly,
                status: 'paid',
                planName: `${config.planName} Trial Setup`
              }
            ]
          });
          this.saveSaaSToStorage();
        }
      }
    } catch (e) {
      console.warn('Failed to hydrate SaaS data from storage:', e);
    }
  }

  changePlan(tier: SubscriptionTier): void {
    const config = getPlanConfig(tier);
    const oldLimit = this._state.creditsLimit;
    const newLimit = config.creditsLimit;
    const price = config.priceMonthly;

    const txId = `tx-up-${Math.random().toString(36).slice(2, 9)}`;
    const tx = createCreditTx({
      id: txId,
      type: 'upgrade',
      creditsDeducted: -(newLimit - oldLimit),
      details: `Upgraded to ${config.planName} Package`,
    });

    const invId = `inv-${Math.random().toString(36).slice(2, 9)}`;
    const invoice = createInvoice({
      id: invId,
      amount: price,
      planName: `${config.planName} Subscription (Monthly Recurrent)`,
    });

    this.setState({
      tier,
      creditsLimit: newLimit,
      creditsRemaining: newLimit,
      transactions: [tx, ...this._state.transactions],
      invoices: [invoice, ...this._state.invoices],
    });

    this.saveSaaSToStorage();
  }

  topUpCredits(amount: number, costDollars: number): void {
    const txId = `tx-topup-${Math.random().toString(36).slice(2, 9)}`;
    const tx = createCreditTx({
      id: txId,
      type: 'purchase',
      creditsDeducted: -amount,
      details: `Purchased Credit Boost (+${amount} Credits pack)`,
    });

    const invId = `inv-${Math.random().toString(36).slice(2, 9)}`;
    const invoice = createInvoice({
      id: invId,
      amount: costDollars,
      planName: `Credit Micro-boost Pack (+${amount} Token Balance)`,
    });

    this.setState({
      creditsRemaining: Math.min(this._state.creditsLimit * 2, this._state.creditsRemaining + amount),
      transactions: [tx, ...this._state.transactions],
      invoices: [invoice, ...this._state.invoices],
    });

    this.saveSaaSToStorage();
  }

  resetToDefaults(): void {
    try {
      localStorage.removeItem('nanobanana_saas_data');
      localStorage.removeItem('galx_workspace_session');
    } catch {}
    window.location.reload();
  }

  private getCreditCost(type: 'generation' | 'edit'): number {
    return type === 'edit' ? 2 : this._state.selectedModel === 'google/nano-banana-2-hd' ? 20 : 10;
  }

  // --- Avatar Operations ---

  async generate(prompt: string, referenceImage?: string): Promise<void> {
    if (!prompt.trim()) return;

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
      const imageData = await this.aiService.generateAvatar(prompt, referenceImage, model);
      const newAvatar = createAvatar({
        id: crypto.randomUUID(),
        imageData,
        prompt,
      });

      await this.storageService.saveAvatar(newAvatar);
      
      const txId = `tx-gen-${Math.random().toString(36).slice(2, 9)}`;
      const tx = createCreditTx({
        id: txId,
        type: 'generation',
        creditsDeducted: creditCost,
        details: `Generated: "${prompt.slice(0, 36)}..." using ${model}`,
      });

      this.setState({
        loadingState: 'idle',
        avatars: [newAvatar, ...this._state.avatars],
        selectedAvatarId: newAvatar.id,
        creditsRemaining: Math.max(0, this._state.creditsRemaining - creditCost),
        transactions: [tx, ...this._state.transactions],
      });
      this.saveSaaSToStorage();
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
      
      const txId = `tx-edit-${Math.random().toString(36).slice(2, 9)}`;
      const tx = createCreditTx({
        id: txId,
        type: 'edit',
        creditsDeducted: editCost,
        details: `Variation Applied: "${instruction.slice(0, 36)}..."`,
      });

      this.setState({
        loadingState: 'idle',
        avatars: [newAvatar, ...this._state.avatars],
        selectedAvatarId: newAvatar.id,
        creditsRemaining: Math.max(0, this._state.creditsRemaining - editCost),
        transactions: [tx, ...this._state.transactions],
      });
      this.saveSaaSToStorage();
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

    if (model === 'google/nano-banana-2-hd' && tier === 'free') {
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
      const txId = `tx-batch-${Math.random().toString(36).slice(2, 9)}`;
      const tx = createCreditTx({
        id: txId,
        type: 'batch',
        creditsDeducted: deductedCost,
        details: `Batch completed: Generated ${successes} avatars using ${model}`,
      });

      this.setState({
        loadingState: 'idle',
        batchProgress: null,
        queue: [],
        creditsRemaining: Math.max(0, this._state.creditsRemaining - deductedCost),
        transactions: [tx, ...this._state.transactions],
      });
      this.saveSaaSToStorage();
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
      const txId = `tx-seq-${Math.random().toString(36).slice(2, 9)}`;
      const tx = createCreditTx({
        id: txId,
        type: 'batch',
        creditsDeducted: finalCost,
        details: `Processed sequencer queue: ${successes} variations loaded using ${model}`,
      });

      this.setState({
        loadingState: 'idle',
        batchProgress: null,
        queue: [],
        creditsRemaining: Math.max(0, this._state.creditsRemaining - finalCost),
        transactions: [tx, ...this._state.transactions],
      });
      this.saveSaaSToStorage();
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