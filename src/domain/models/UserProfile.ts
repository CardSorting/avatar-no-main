/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business entity — no I/O, no React, no external dependencies

export type SubscriptionTier = 'free' | 'creator' | 'studio';

export interface SaasSubscription {
  tier: SubscriptionTier;
  planName: string;
  creditsRemaining: number;
  creditsLimit: number;
  priceMonthly: number;
  status: 'active' | 'canceled' | 'past_due';
  expiresAt: number;
  autoRenew: boolean;
}

export interface CreditTxLog {
  id: string;
  timestamp: number;
  type: 'generation' | 'edit' | 'batch' | 'upgrade' | 'purchase';
  creditsDeducted: number;
  details: string;
  status: 'success' | 'failed';
}

export interface InvoiceItem {
  id: string;
  date: number;
  amount: number;
  status: 'paid' | 'pending' | 'failed';
  planName: string;
}

export interface SaasMetrics {
  totalGenerated: number;
  conversationsCount: number;
  successRate: number;
  creditBurnTrend: { day: string; value: number }[];
}

/** Billing workspace slice shown in dashboard SaaS views. */
export interface SaasWorkspaceState {
  subscription: SaasSubscription;
  transactions: CreditTxLog[];
  invoices: InvoiceItem[];
  selectedModel: string;
}

export function getPlanConfig(tier: SubscriptionTier): {
  planName: string;
  creditsLimit: number;
  priceMonthly: number;
  storageLimit: number;
  maxBatchSize: number;
} {
  switch (tier) {
    case 'creator':
      return {
        planName: 'Premium Creator',
        creditsLimit: 250,
        priceMonthly: 19,
        storageLimit: 100,
        maxBatchSize: 10,
      };
    case 'studio':
      return {
        planName: 'Pro Studio',
        creditsLimit: 1200,
        priceMonthly: 49,
        storageLimit: Infinity,
        maxBatchSize: 30,
      };
    case 'free':
    default:
      return {
        planName: 'Free Starter',
        creditsLimit: 50,
        priceMonthly: 0,
        storageLimit: 10,
        maxBatchSize: 3,
      };
  }
}

export function createCreditTx(params: {
  id: string;
  type: CreditTxLog['type'];
  creditsDeducted: number;
  details: string;
}): CreditTxLog {
  return {
    id: params.id,
    timestamp: Date.now(),
    type: params.type,
    creditsDeducted: params.creditsDeducted,
    details: params.details,
    status: 'success',
  };
}

export function createInvoice(params: {
  id: string;
  amount: number;
  planName: string;
  status?: InvoiceItem['status'];
}): InvoiceItem {
  return {
    id: params.id,
    date: Date.now(),
    amount: params.amount,
    status: params.status ?? 'paid',
    planName: params.planName,
  };
}