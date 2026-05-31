
import { AvatarState, AvatarAction, SubscriptionTier } from '../types';

export const initialSaasState: AvatarState['saas'] = {
  subscription: {
    tier: 'free',
    planName: 'Free Starter',
    creditsRemaining: 30, // 30 remaining out of 50 default starter credits
    creditsLimit: 50,
    priceMonthly: 0,
    status: 'active',
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    autoRenew: true
  },
  transactions: [
    {
      id: 'tx-init-bonus',
      timestamp: Date.now() - 3 * 24 * 3600 * 1000,
      type: 'upgrade',
      creditsDeducted: -50,
      details: 'Welcome Bonus Credits Package',
      status: 'success'
    },
    {
      id: 'tx-mock-gen-01',
      timestamp: Date.now() - 2 * 24 * 3600 * 1000,
      type: 'generation',
      creditsDeducted: 10,
      details: 'Concept Generation: Futuristic Cyberpunk portrait',
      status: 'success'
    },
    {
      id: 'tx-mock-edit-01',
      timestamp: Date.now() - 1 * 24 * 3600 * 1000,
      type: 'edit',
      creditsDeducted: 2,
      details: 'Variation: Apply cinematic style background',
      status: 'success'
    },
    {
      id: 'tx-mock-edit-02',
      timestamp: Date.now() - 12 * 3600 * 1000,
      type: 'edit',
      creditsDeducted: 2,
      details: 'Variation: Inject glowing cyber-visor SFX',
      status: 'success'
    },
    {
      id: 'tx-mock-edit-03',
      timestamp: Date.now() - 4 * 3600 * 1000,
      type: 'edit',
      creditsDeducted: 2,
      details: 'Variation: Smooth leather skin texture blending',
      status: 'success'
    },
    {
      id: 'tx-mock-edit-04',
      timestamp: Date.now() - 2 * 3600 * 1000,
      type: 'edit',
      creditsDeducted: 4,
      details: 'Batch Sequencer: Cinematic traits execution',
      status: 'success'
    }
  ],
  invoices: [
    {
      id: 'inv-init-signup',
      date: Date.now() - 3 * 24 * 3600 * 1000,
      amount: 0,
      status: 'paid',
      planName: 'Free Starter Trial Setup'
    }
  ],
  selectedModel: 'gemini-2.5-flash-image'
};

export const initialState: AvatarState = {
  avatars: [],
  selectedAvatarId: null,
  loadingState: 'idle',
  error: null,
  queue: [],
  batchProgress: null,
  saas: initialSaasState
};

export function avatarReducer(state: AvatarState, action: AvatarAction): AvatarState {
  // Sync to ensure state saves
  const syncSaasStorage = (updatedSaas: AvatarState['saas']) => {
    try {
      localStorage.setItem('nanobanana_saas_data', JSON.stringify(updatedSaas));
    } catch (e) {
      console.warn('Failed to persist SaaS state to localStorage:', e);
    }
  };

  switch (action.type) {
    case 'GENERATE_START':
      return { ...state, loadingState: 'generating', error: null };
    
    case 'GENERATE_SUCCESS':
      return {
        ...state,
        loadingState: 'idle',
        avatars: [action.payload, ...state.avatars],
        selectedAvatarId: action.payload.id,
      };

    case 'GENERATE_FAILURE':
      return { ...state, loadingState: 'idle', error: action.payload };

    case 'SELECT_AVATAR':
      return { ...state, selectedAvatarId: action.payload };

    case 'EDIT_START':
      return { ...state, loadingState: 'editing', error: null };

    case 'EDIT_SUCCESS':
      return {
        ...state,
        loadingState: 'idle',
        avatars: [action.payload, ...state.avatars],
        selectedAvatarId: action.payload.id,
      };

    case 'EDIT_FAILURE':
      return { ...state, loadingState: 'idle', error: action.payload };

    case 'DELETE_AVATAR':
      const remainingAvatars = state.avatars.filter(a => a.id !== action.payload);
      return {
        ...state,
        avatars: remainingAvatars,
        selectedAvatarId: state.selectedAvatarId === action.payload ? null : state.selectedAvatarId
      };

    case 'DELETE_ALL':
      return { ...state, avatars: [], selectedAvatarId: null, queue: [] };

    case 'DISMISS_ERROR':
      return { ...state, error: null };

    case 'LOAD_SUCCESS':
      return { ...state, avatars: action.payload };

    case 'UPDATE_AVATAR':
      return {
        ...state,
        avatars: state.avatars.map(a => a.id === action.payload.id ? action.payload : a),
        selectedAvatarId: state.selectedAvatarId === action.payload.id ? action.payload.id : state.selectedAvatarId
      };

    // --- Queue & Batch Logic ---

    case 'ADD_QUEUE_ITEM':
      return { ...state, queue: [...state.queue, action.payload] };

    case 'REMOVE_QUEUE_ITEM':
      return { ...state, queue: state.queue.filter(item => item.id !== action.payload) };

    case 'SET_QUEUE':
      return { ...state, queue: action.payload };

    case 'CLEAR_QUEUE':
      return { ...state, queue: [] };

    case 'BATCH_START':
      return { 
        ...state, 
        loadingState: 'batching', 
        error: null,
        batchProgress: { current: 0, total: action.payload }
      };

    case 'BATCH_PROGRESS':
      return {
        ...state,
        batchProgress: state.batchProgress 
          ? { ...state.batchProgress, current: action.payload }
          : null
      };

    case 'BATCH_ITEM_SUCCESS':
      return {
        ...state,
        avatars: [action.payload, ...state.avatars],
        selectedAvatarId: action.payload.id
      };

    case 'BATCH_COMPLETE':
      return {
        ...state,
        loadingState: 'idle',
        batchProgress: null,
        queue: []
      };

    // --- SaaS Actions ---

    case 'SAAS_SYNC':
      return {
        ...state,
        saas: action.payload
      };

    case 'SAAS_UPDATE_TIER': {
      const { tier, resetCredits } = action.payload;
      let planName = 'Free Starter';
      let creditsLimit = 50;
      let priceMonthly = 0;

      if (tier === 'creator') {
        planName = 'Premium Creator';
        creditsLimit = 250;
        priceMonthly = 19;
      } else if (tier === 'studio') {
        planName = 'Pro Studio';
        creditsLimit = 1200;
        priceMonthly = 49;
      }

      const creditsRemaining = resetCredits 
        ? creditsLimit 
        : Math.min(state.saas.subscription.creditsRemaining + (creditsLimit - state.saas.subscription.creditsLimit), creditsLimit * 1.5);

      const updatedSaas: AvatarState['saas'] = {
        ...state.saas,
        subscription: {
          ...state.saas.subscription,
          tier,
          planName,
          creditsLimit,
          priceMonthly,
          creditsRemaining: Math.max(0, Math.round(creditsRemaining)),
          expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        }
      };

      syncSaasStorage(updatedSaas);
      return {
        ...state,
        saas: updatedSaas
      };
    }

    case 'SAAS_ADD_TRANSACTION': {
      const updatedSaas: AvatarState['saas'] = {
        ...state.saas,
        transactions: [action.payload, ...state.saas.transactions]
      };
      
      syncSaasStorage(updatedSaas);
      return {
        ...state,
        saas: updatedSaas
      };
    }

    case 'SAAS_DEDUCT_CREDITS': {
      const { amount, tx } = action.payload;
      const updatedSaas: AvatarState['saas'] = {
        ...state.saas,
        subscription: {
          ...state.saas.subscription,
          creditsRemaining: Math.max(0, state.saas.subscription.creditsRemaining - amount)
        },
        transactions: [tx, ...state.saas.transactions]
      };

      syncSaasStorage(updatedSaas);
      return {
        ...state,
        saas: updatedSaas
      };
    }

    case 'SAAS_ADD_CREDITS': {
      const { amount, tx } = action.payload;
      const updatedSaas: AvatarState['saas'] = {
        ...state.saas,
        subscription: {
          ...state.saas.subscription,
          creditsRemaining: Math.min(state.saas.subscription.creditsLimit * 2, state.saas.subscription.creditsRemaining + amount)
        },
        transactions: [tx, ...state.saas.transactions]
      };

      syncSaasStorage(updatedSaas);
      return {
        ...state,
        saas: updatedSaas
      };
    }

    case 'SAAS_SET_MODEL': {
      const updatedSaas: AvatarState['saas'] = {
        ...state.saas,
        selectedModel: action.payload
      };

      syncSaasStorage(updatedSaas);
      return {
        ...state,
        saas: updatedSaas
      };
    }

    case 'SAAS_ADD_INVOICE': {
      const updatedSaas: AvatarState['saas'] = {
        ...state.saas,
        invoices: [action.payload, ...state.saas.invoices]
      };

      syncSaasStorage(updatedSaas);
      return {
        ...state,
        saas: updatedSaas
      };
    }

    default:
      return state;
  }
}
