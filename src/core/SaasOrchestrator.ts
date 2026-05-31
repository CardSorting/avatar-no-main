/**
 * [LAYER: CORE]
 */
// [CORE LAYER] SaaS orchestrator — manages subscription, credits, and billing logic

import {
  SubscriptionTier,
  SaasSubscription,
  CreditTxLog,
  InvoiceItem,
  getPlanConfig,
  createCreditTx,
  createInvoice,
} from '../domain/models/UserProfile';
import { ISaasStorageService } from '../infrastructure/contracts/ISaasStorageService';

export function createDefaultSubscription(tier: SubscriptionTier = 'free'): SaasSubscription {
  const config = getPlanConfig(tier);
  return {
    tier,
    planName: config.planName,
    creditsRemaining: config.creditsLimit,
    creditsLimit: config.creditsLimit,
    priceMonthly: config.priceMonthly,
    status: 'active',
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    autoRenew: true,
  };
}

export class SaasOrchestrator {
  private _subscription: SaasSubscription;
  private _transactions: CreditTxLog[] = [];
  private _invoices: InvoiceItem[] = [];

  constructor(private storage: ISaasStorageService) {
    this._subscription = createDefaultSubscription('free');
    this._transactions = [];
    this._invoices = [];
  }

  get subscription(): SaasSubscription {
    return this._subscription;
  }

  get transactions(): CreditTxLog[] {
    return [...this._transactions];
  }

  get invoices(): InvoiceItem[] {
    return [...this._invoices];
  }

  async initialize(): Promise<void> {
    const saved = await this.storage.getSubscription();
    if (saved) {
      this._subscription = saved;
    }
  }

  async changePlan(tier: SubscriptionTier): Promise<void> {
    const config = getPlanConfig(tier);
    const oldLimit = this._subscription.creditsLimit;

    this._subscription = {
      ...this._subscription,
      tier,
      planName: config.planName,
      creditsLimit: config.creditsLimit,
      priceMonthly: config.priceMonthly,
      creditsRemaining: config.creditsLimit,
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };

    const tx = createCreditTx({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      type: 'upgrade',
      creditsDeducted: -(config.creditsLimit - oldLimit),
      details: `Upgraded to ${config.planName}`,
    });

    const invoice = createInvoice({
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      amount: config.priceMonthly,
      planName: `${config.planName} Subscription (Monthly)`,
    });

    this._transactions = [tx, ...this._transactions];
    this._invoices = [invoice, ...this._invoices];

    await this.storage.saveSubscription(this._subscription);
  }

  topUpCredits(amount: number, costDollars: number): void {
    this._subscription = {
      ...this._subscription,
      creditsRemaining: Math.min(
        this._subscription.creditsLimit * 2,
        this._subscription.creditsRemaining + amount
      ),
    };

    const tx = createCreditTx({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      type: 'purchase',
      creditsDeducted: -amount,
      details: `Purchased Credit Boost (+${amount} Credits)`,
    });

    const invoice = createInvoice({
      id: `inv-${crypto.randomUUID().slice(0, 8)}`,
      amount: costDollars,
      planName: `Credit Micro-boost Pack (+${amount} Tokens)`,
    });

    this._transactions = [tx, ...this._transactions];
    this._invoices = [invoice, ...this._invoices];
  }

  deductCredits(amount: number, details: string): CreditTxLog | null {
    if (this._subscription.creditsRemaining < amount) return null;

    this._subscription = {
      ...this._subscription,
      creditsRemaining: this._subscription.creditsRemaining - amount,
    };

    const tx = createCreditTx({
      id: `tx-${crypto.randomUUID().slice(0, 8)}`,
      type: 'generation',
      creditsDeducted: amount,
      details,
    });

    this._transactions = [tx, ...this._transactions];
    return tx;
  }

  canAfford(amount: number): boolean {
    return this._subscription.creditsRemaining >= amount;
  }

  async reset(): Promise<void> {
    await this.storage.clear();
    this._subscription = createDefaultSubscription('free');
    this._transactions = [];
    this._invoices = [];
  }
}