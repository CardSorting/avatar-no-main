import { useReducer, useCallback, useEffect } from 'react';
import { avatarReducer, initialState } from '../store/avatarReducer';
import { IAiService } from '../src/infrastructure/contracts/IAiService';
import { avatarStorage } from '../services/storageService';
import { Avatar, Trait, QueueItem, SubscriptionTier, CreditTxLog, InvoiceItem } from '../types';

export const useAvatarStudio = (aiService: IAiService) => {
  const [state, dispatch] = useReducer(avatarReducer, initialState);

  // Initial load of Avatars from IndexedDB and SaaS settings from LocalStorage
  useEffect(() => {
    const hydrateState = async () => {
      // 1. Hydrate Avatars
      const savedAvatars = await avatarStorage.getAllAvatars();
      if (savedAvatars && savedAvatars.length > 0) {
        dispatch({ type: 'LOAD_SUCCESS', payload: savedAvatars });
      }

      // 2. Hydrate SaaS State
      try {
        const cachedSaas = localStorage.getItem('nanobanana_saas_data');
        if (cachedSaas) {
          const parsed = JSON.parse(cachedSaas);
          // Simple validation before syncing
          if (parsed && parsed.subscription && Array.isArray(parsed.transactions)) {
            dispatch({ type: 'SAAS_SYNC', payload: parsed });
          }
        }
      } catch (e) {
        console.warn("Failed to hydrate SaaS from local storage", e);
      }
    };
    hydrateState();
  }, []);

  // Selector for currently active avatar
  const selectedAvatar = state.avatars.find(a => a.id === state.selectedAvatarId);

  // SaaS Helper Selectors
  const getStorageLimit = useCallback((tier: SubscriptionTier) => {
    if (tier === 'creator') return 100;
    if (tier === 'studio') return Infinity;
    return 10; // Free Starter
  }, []);

  const getCreditCost = useCallback((model: string, type: 'generation' | 'edit') => {
    if (type === 'edit') return 2;
    // Generation
    return model === 'google/nano-banana-2-hd' ? 20 : 10;
  }, []);

  // --- SaaS Action Creators (propagated to dashboard) ---

  const selectModel = useCallback((model: string) => {
    dispatch({ type: 'SAAS_SET_MODEL', payload: model });
  }, []);

  const changePlan = useCallback((tier: SubscriptionTier) => {
    // Determine info based on tier
    let planLabel = "Free Starter";
    let cost = 0;
    let oldLimit = state.saas.subscription.creditsLimit;
    let newLimit = 50;

    if (tier === 'creator') {
      planLabel = "Premium Creator";
      cost = 19;
      newLimit = 250;
    } else if (tier === 'studio') {
      planLabel = "Pro Studio";
      cost = 49;
      newLimit = 1200;
    }

    // 1. Transaction Log
    const txId = `tx-${Math.random().toString(36).slice(2, 9)}`;
    const tx: CreditTxLog = {
      id: txId,
      timestamp: Date.now(),
      type: 'upgrade',
      creditsDeducted: -(newLimit - oldLimit), // positive adding credits
      details: `Upgraded to ${planLabel} Package`,
      status: 'success'
    };

    // 2. Invoice Log
    const invId = `inv-${Math.random().toString(36).slice(2, 9)}`;
    const invoice: InvoiceItem = {
      id: invId,
      date: Date.now(),
      amount: cost,
      status: 'paid',
      planName: `${planLabel} Subscription (Monthly Recurrent)`
    };

    // 3. Dispatch changes
    dispatch({ type: 'SAAS_UPDATE_TIER', payload: { tier, resetCredits: true } });
    dispatch({ type: 'SAAS_ADD_TRANSACTION', payload: tx });
    dispatch({ type: 'SAAS_ADD_INVOICE', payload: invoice });
  }, [state.saas.subscription.creditsLimit]);

  const topUpCredits = useCallback((amount: number, costDollars: number) => {
    const txId = `tx-${Math.random().toString(36).slice(2, 9)}`;
    const tx: CreditTxLog = {
      id: txId,
      timestamp: Date.now(),
      type: 'purchase',
      creditsDeducted: -amount,
      details: `Purchased Credit Boost (+${amount} Credits pack)`,
      status: 'success'
    };

    const invId = `inv-${Math.random().toString(36).slice(2, 9)}`;
    const invoice: InvoiceItem = {
      id: invId,
      date: Date.now(),
      amount: costDollars,
      status: 'paid',
      planName: `Credit Micro-boost Pack (+${amount} Token Balance)`
    };

    dispatch({ type: 'SAAS_ADD_CREDITS', payload: { amount, tx } });
    dispatch({ type: 'SAAS_ADD_INVOICE', payload: invoice });
  }, []);

  const resetToDefaults = useCallback(() => {
    localStorage.removeItem('nanobanana_saas_data');
    window.location.reload();
  }, []);

  // --- Avatar Forge & Edit Operations with Constraints ---

  const generate = useCallback(async (prompt: string, referenceImage?: string) => {
    if (!prompt.trim()) return;

    const saasState = state.saas;
    const tier = saasState.subscription.tier;
    const model = saasState.selectedModel;
    const remainingCredits = saasState.subscription.creditsRemaining;

    // 1. Tier Model Restrictions Check
    if (model === 'google/nano-banana-2-hd' && tier === 'free') {
      dispatch({ 
        type: 'GENERATE_FAILURE', 
        payload: 'HD Image Generation model (google/nano-banana-2-hd) is locked on the Free plan. Switch back to google/nano-banana-2 or upgrade your plan in the SaaS Dashboard.' 
      });
      return;
    }

    // 2. Storage Limit Check
    const activeLimit = getStorageLimit(tier);
    if (state.avatars.length >= activeLimit) {
      dispatch({ 
        type: 'GENERATE_FAILURE', 
        payload: `Forge Studio capacity reached for your tier (Max ${activeLimit} avatars). Delete existing avatars or upgrade in the SaaS Dashboard for a larger collection limit.` 
      });
      return;
    }

    // 3. Credits Balance Check
    const creditCost = getCreditCost(model, 'generation');
    if (remainingCredits < creditCost) {
      dispatch({ 
        type: 'GENERATE_FAILURE', 
        payload: `Missing credit balance. Generation requires ${creditCost} credits (Your balance: ${remainingCredits} credits). Top up or upgrade on the SaaS Hub.` 
      });
      return;
    }

    dispatch({ type: 'GENERATE_START' });
    try {
      // Execute the genuine Cloudflare Workers AI prompt
      const imageData = await aiService.generateAvatar(prompt, referenceImage, model);
      
      const newAvatar: Avatar = {
        id: crypto.randomUUID(),
        imageData,
        prompt,
        createdAt: Date.now(),
      };
      
      // Save avatar in Local DB
      await avatarStorage.saveAvatar(newAvatar);
      
      // Log SaaS Transaction
      const txId = `tx-gen-${Math.random().toString(36).slice(2, 9)}`;
      const tx: CreditTxLog = {
        id: txId,
        timestamp: Date.now(),
        type: 'generation',
        creditsDeducted: creditCost,
        details: `Generated: "${prompt.slice(0, 36)}..." using ${model}`,
        status: 'success'
      };

      // Dispatches success
      dispatch({ type: 'SAAS_DEDUCT_CREDITS', payload: { amount: creditCost, tx } });
      dispatch({ type: 'GENERATE_SUCCESS', payload: newAvatar });
      
    } catch (error: any) {
      console.error("Generation workflow failed:", error);
      dispatch({ type: 'GENERATE_FAILURE', payload: error.message || 'Generation failed' });
    }
  }, [state.saas, state.avatars.length, getStorageLimit, getCreditCost]);

  const generateBatch = useCallback(async (items: { prompt: string; referenceImage?: string }[]) => {
    if (!items || items.length === 0) return;

    const saasState = state.saas;
    const tier = saasState.subscription.tier;
    const model = saasState.selectedModel;
    const remainingCredits = saasState.subscription.creditsRemaining;

    // 1. Model Check
    if (model === 'google/nano-banana-2-hd' && tier === 'free') {
      dispatch({ 
        type: 'GENERATE_FAILURE', 
        payload: 'HD Image Generation model is locked on the Free plan. Please upgrade to run batch sequences with google/nano-banana-2-hd.' 
      });
      return;
    }

    // 2. Capacity Check
    const activeLimit = getStorageLimit(tier);
    if (state.avatars.length + items.length > activeLimit) {
      dispatch({ 
        type: 'GENERATE_FAILURE', 
        payload: `Batch size exceeds library capacity. Current slots available: ${activeLimit - state.avatars.length}. Go to SaaS Dashboard to expand storage.` 
      });
      return;
    }

    // 3. Batch Size Tier Cap (Max 3 on Free, Max 10 on Creator, Studio Unlimited)
    const maxQueueSize = tier === 'free' ? 3 : (tier === 'creator' ? 10 : 30);
    if (items.length > maxQueueSize) {
      dispatch({
        type: 'GENERATE_FAILURE',
        payload: `Batch size of ${items.length} exceeds the max batch cap of ${maxQueueSize} for the ${saasState.subscription.planName} tier.`
      });
      return;
    }

    // 4. Credits Cost check
    const costPerPrompt = getCreditCost(model, 'generation');
    const totalCost = items.length * costPerPrompt;
    if (remainingCredits < totalCost) {
      dispatch({ 
        type: 'GENERATE_FAILURE', 
        payload: `Insufficient credits. This batch sequence requires ${totalCost} credits (Your balance: ${remainingCredits} credits).` 
      });
      return;
    }

    dispatch({ type: 'BATCH_START', payload: items.length });

    try {
      let batchSuccesses = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.prompt) continue;
        
        dispatch({ type: 'BATCH_PROGRESS', payload: i + 1 });
        
        // Rate limit space buffer (6s)
        if (i > 0) await new Promise(r => setTimeout(r, 6000));

        const imageData = await aiService.generateAvatar(item.prompt, item.referenceImage, model);
        const newAvatar: Avatar = {
          id: crypto.randomUUID(),
          imageData,
          prompt: item.prompt,
          createdAt: Date.now(),
        };
        
        await avatarStorage.saveAvatar(newAvatar);
        dispatch({ type: 'BATCH_ITEM_SUCCESS', payload: newAvatar });
        batchSuccesses++;
      }

      // Record SaaS deduction
      const deductedCost = batchSuccesses * costPerPrompt;
      const txId = `tx-batch-${Math.random().toString(36).slice(2, 9)}`;
      const tx: CreditTxLog = {
        id: txId,
        timestamp: Date.now(),
        type: 'batch',
        creditsDeducted: deductedCost,
        details: `Batch completed: Generated ${batchSuccesses} avatars using ${model}`,
        status: 'success'
      };

      dispatch({ type: 'SAAS_DEDUCT_CREDITS', payload: { amount: deductedCost, tx } });
      dispatch({ type: 'BATCH_COMPLETE' });
    } catch (error: any) {
      console.error("Batch generation failed:", error);
      dispatch({ type: 'GENERATE_FAILURE', payload: error.message || 'Batch generation failed' });
    }
  }, [state.saas, state.avatars.length, getStorageLimit, getCreditCost]);

  const edit = useCallback(async (instruction: string) => {
    if (!selectedAvatar || !instruction.trim()) return;

    const saasState = state.saas;
    const tier = saasState.subscription.tier;
    const model = saasState.selectedModel;
    const remainingCredits = saasState.subscription.creditsRemaining;

    // 1. Capacity Check
    const activeLimit = getStorageLimit(tier);
    if (state.avatars.length >= activeLimit) {
      dispatch({ 
        type: 'EDIT_FAILURE', 
        payload: `Storage capacity reached (${activeLimit} avatars). Delete items or upgrade in SaaS Dashboard before creating variations.` 
      });
      return;
    }

    // 2. Cost Check (editing costs 2 credits)
    const editCost = getCreditCost(model, 'edit');
    if (remainingCredits < editCost) {
      dispatch({ 
        type: 'EDIT_FAILURE', 
        payload: `Insufficient credits. Applying a custom variation costs ${editCost} credits (Your balance: ${remainingCredits} credits).` 
      });
      return;
    }

    dispatch({ type: 'EDIT_START' });
    try {
      const imageData = await aiService.editAvatar(selectedAvatar.imageData, instruction, model);
      const newAvatar: Avatar = {
        id: crypto.randomUUID(),
        imageData,
        prompt: instruction,
        createdAt: Date.now(),
        parentId: selectedAvatar.id
      };
      
      await avatarStorage.saveAvatar(newAvatar);

      const txId = `tx-edit-${Math.random().toString(36).slice(2, 9)}`;
      const tx: CreditTxLog = {
        id: txId,
        timestamp: Date.now(),
        type: 'edit',
        creditsDeducted: editCost,
        details: `Variation Applied: "${instruction.slice(0, 36)}..."`,
        status: 'success'
      };

      dispatch({ type: 'SAAS_DEDUCT_CREDITS', payload: { amount: editCost, tx } });
      dispatch({ type: 'EDIT_SUCCESS', payload: newAvatar });

    } catch (error: any) {
      console.error("Edit workflow failed:", error);
      dispatch({ type: 'EDIT_FAILURE', payload: error.message || 'Edit failed' });
    }
  }, [state.saas, state.avatars.length, selectedAvatar, getStorageLimit, getCreditCost]);

  const selectAvatar = useCallback((id: string) => dispatch({ type: 'SELECT_AVATAR', payload: id }), []);

  const deleteAvatar = useCallback(async (id: string) => {
    try {
      await avatarStorage.deleteAvatar(id);
      dispatch({ type: 'DELETE_AVATAR', payload: id });
    } catch (error) {
       console.error("Failed to delete avatar:", error);
       dispatch({ type: 'DELETE_AVATAR', payload: id });
    }
  }, []);

  const updateAvatar = useCallback(async (updated: Avatar) => {
    try {
      await avatarStorage.saveAvatar(updated);
      dispatch({ type: 'UPDATE_AVATAR', payload: updated });
    } catch (error) {
      console.error("Failed to update avatar:", error);
    }
  }, []);

  const deleteAll = useCallback(async () => {
    try {
      await avatarStorage.clearStore();
      dispatch({ type: 'DELETE_ALL' });
    } catch (error) {
      console.error("Failed to clear library:", error);
      dispatch({ type: 'DELETE_ALL' }); 
    }
  }, []);

  const dismissError = useCallback(() => dispatch({ type: 'DISMISS_ERROR' }), []);

  // --- Batch / Queue Actions with Credits ---

  const addTraitToQueue = useCallback((trait: Trait) => {
    const item: QueueItem = {
        id: crypto.randomUUID(),
        type: 'trait',
        label: trait.name,
        prompt: trait.promptSuffix,
        icon: trait.icon,
        traitId: trait.id
    };
    dispatch({ type: 'ADD_QUEUE_ITEM', payload: item });
  }, []);

  const addTextToQueue = useCallback((text: string) => {
    const item: QueueItem = {
        id: crypto.randomUUID(),
        type: 'text',
        label: text,
        prompt: text,
        icon: '✏️'
    };
    dispatch({ type: 'ADD_QUEUE_ITEM', payload: item });
  }, []);

  const removeQueueItem = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_QUEUE_ITEM', payload: id });
  }, []);

  const setQueue = useCallback((items: QueueItem[]) => {
    dispatch({ type: 'SET_QUEUE', payload: items });
  }, []);

  const clearQueue = useCallback(() => {
    dispatch({ type: 'CLEAR_QUEUE' });
  }, []);

  const runBatch = useCallback(async () => {
    if (state.queue.length === 0 || !selectedAvatar) return;

    const saasState = state.saas;
    const tier = saasState.subscription.tier;
    const model = saasState.selectedModel;
    const remainingCredits = saasState.subscription.creditsRemaining;

    // 1. Capacity check
    const activeLimit = getStorageLimit(tier);
    if (state.avatars.length + state.queue.length > activeLimit) {
      dispatch({ 
        type: 'EDIT_FAILURE', 
        payload: `SaaS Batch sequence exceeds your library storage limit. Slots available: ${activeLimit - state.avatars.length}. Delete items or upgrade.` 
      });
      return;
    }

    // 2. Costs check (costs 2 credits per queue item)
    const costPerItem = getCreditCost(model, 'edit');
    const totalCost = state.queue.length * costPerItem;
    if (remainingCredits < totalCost) {
      dispatch({
        type: 'EDIT_FAILURE',
        payload: `Insufficient SaaS credits. Processing this ${state.queue.length}-step trait queue requires ${totalCost} credits (Your balance: ${remainingCredits} credits).`
      });
      return;
    }
    
    dispatch({ type: 'BATCH_START', payload: state.queue.length });
    
    const sourceImageData = selectedAvatar.imageData;
    const parentId = selectedAvatar.id;

    try {
        let successes = 0;
        for (let i = 0; i < state.queue.length; i++) {
            const item = state.queue[i];
            
            dispatch({ type: 'BATCH_PROGRESS', payload: i + 1 });
            
            // Rate limit space buffer (6s)
            if (i > 0) await new Promise(r => setTimeout(r, 6000));
            
            const newImageData = await aiService.editAvatar(sourceImageData, item.prompt, model);
            
            const newAvatar: Avatar = {
                id: crypto.randomUUID(),
                imageData: newImageData,
                prompt: item.prompt,
                createdAt: Date.now(),
                parentId: parentId
            };
            
            await avatarStorage.saveAvatar(newAvatar);
            dispatch({ type: 'BATCH_ITEM_SUCCESS', payload: newAvatar });
            successes++;
        }

        // Deduct final credit tally
        const finalCost = successes * costPerItem;
        const txId = `tx-seq-${Math.random().toString(36).slice(2, 9)}`;
        const tx: CreditTxLog = {
          id: txId,
          timestamp: Date.now(),
          type: 'batch',
          creditsDeducted: finalCost,
          details: `Processed sequencer queue: ${successes} variations loaded using ${model}`,
          status: 'success'
        };

        dispatch({ type: 'SAAS_DEDUCT_CREDITS', payload: { amount: finalCost, tx } });
        dispatch({ type: 'BATCH_COMPLETE' });

    } catch (error: any) {
        console.error("Batch workflow failed:", error);
        dispatch({ type: 'EDIT_FAILURE', payload: error.message || 'Batch sequence failed' });
    }
  }, [state.queue, selectedAvatar, state.saas, state.avatars.length, getStorageLimit, getCreditCost]);

  return {
    state,
    selectedAvatar,
    actions: {
      generate,
      generateBatch,
      edit,
      selectAvatar,
      deleteAvatar,
      updateAvatar,
      deleteAll,
      dismissError,
      addTraitToQueue,
      addTextToQueue,
      removeQueueItem,
      setQueue,
      clearQueue,
      runBatch,
      
      // SaaS Exports
      selectModel,
      changePlan,
      topUpCredits,
      resetToDefaults
    }
  };
};
