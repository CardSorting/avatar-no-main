/**
 * [LAYER: UI]
 */
// [UI LAYER] Hook — thin wrapper around Core orchestrator, no business logic

import { useState, useEffect, useCallback, useRef } from 'react';
import { AvatarStudioOrchestrator, AvatarStudioState } from '../../core/AvatarStudioOrchestrator';
import { Trait, QueueItem } from '../../domain/models/Trait';
import { SubscriptionTier } from '../../domain/models/UserProfile';
import { EvolutionStage, EvolutionState } from '../../domain/state-machines/EvolutionMachine';
import { getAllTraits, getTraitById, getTraitsByCategory } from '../../infrastructure/TraitLibrary';
import { IStorageService as IAvatarStorage } from '../../infrastructure/contracts/IStorageService';
import { Avatar } from '../../domain/models/Avatar';
import { auth } from '../../infrastructure/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { BatchState } from '../../infrastructure/batchApi';


export interface UseAvatarStudioResult {
  state: AvatarStudioState;
  selectedAvatar: Avatar | undefined;
  creditsPerEdit: number;
  traits: Trait[];
  actions: {
    generate: (prompt: string, referenceImage?: string) => Promise<void>;
    edit: (instruction: string) => Promise<void>;
    generateBatch: (items: { prompt: string; referenceImage?: string }[]) => Promise<void>;
    runBatch: () => Promise<void>;
    selectAvatar: (id: string) => void;
    deleteAvatar: (id: string) => Promise<void>;
    updateAvatar: (updated: import('../../domain/models/Avatar').Avatar) => Promise<void>;
    deleteAll: () => Promise<void>;
    dismissError: () => void;
    addTraitToQueue: (trait: Trait) => void;
    addTextToQueue: (text: string) => void;
    removeQueueItem: (id: string) => void;
    setQueue: (items: QueueItem[]) => void;
    clearQueue: () => void;
    setModel: (model: string) => void;
    changePlan: (tier: SubscriptionTier) => Promise<void>;
    topUpCredits: (amount: number, costDollars: number) => Promise<void>;
    syncFromFirestore: () => Promise<void>;
    resetToDefaults: () => void;
    acceptBatchAvatar: (job: {
      jobId: string;
      imageUrl: string;
      prompt?: string;
      parentJobId?: string | null;
      collectionId?: string | null;
      gachaTier?: 'ur' | 'ssr' | 'sr' | 'r' | null;
    }) => void;
    finishActiveBatch: (batch?: BatchState) => { variantParentId: string | null };
    mergeRemoteAvatars: (avatars: Avatar[]) => void;
    refreshLibrary: () => Promise<void>;
    repairAndSyncLibrary: () => Promise<number>;
  };
  evolutionState: EvolutionState;
  getTraitsByCategory: (category: string) => Trait[];
}

export function useAvatarStudio(
  storageService: IAvatarStorage
): UseAvatarStudioResult {
  const orchestratorRef = useRef<AvatarStudioOrchestrator | null>(null);

  if (!orchestratorRef.current) {
    orchestratorRef.current = new AvatarStudioOrchestrator(storageService);
  }

  const orchestrator = orchestratorRef.current;
  const [state, setState] = useState<AvatarStudioState>(orchestrator.state);

  useEffect(() => {
    const unsubscribe = orchestrator.subscribe(() => {
      setState({ ...orchestrator.state });
    });
    return unsubscribe;
  }, [orchestrator]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      try {
        await orchestrator.syncFromFirestore();
        if (user) {
          const savedAvatars = await storageService.getAllAvatars();
          await orchestrator.hydrate(savedAvatars);
        }
      } catch (error) {
        console.warn('Failed to hydrate avatar studio on auth change', error);
      }
    });

    return unsubscribe;
  }, [orchestrator, storageService]);

  useEffect(() => {
    let syncing = false;

    const syncWorkspace = () => {
      if (syncing || document.visibilityState !== 'visible' || !auth.currentUser) {
        return;
      }

      syncing = true;
      void (async () => {
        await orchestrator.flushPendingAvatarSaves();
        await orchestrator.syncFromFirestore();
        const savedAvatars = await storageService.getAllAvatars();
        await orchestrator.hydrate(savedAvatars);
      })()
        .catch((error) => {
          console.warn('Failed to sync avatar studio workspace', error);
        })
        .finally(() => {
          syncing = false;
        });
    };

    const flushPendingSaves = () => {
      if (auth.currentUser) {
        void orchestrator.flushPendingAvatarSaves();
      }
    };

    window.addEventListener('focus', syncWorkspace);
    window.addEventListener('pagehide', flushPendingSaves);
    document.addEventListener('visibilitychange', syncWorkspace);
    document.addEventListener('visibilitychange', flushPendingSaves);
    return () => {
      window.removeEventListener('focus', syncWorkspace);
      window.removeEventListener('pagehide', flushPendingSaves);
      document.removeEventListener('visibilitychange', syncWorkspace);
      document.removeEventListener('visibilitychange', flushPendingSaves);
    };
  }, [orchestrator, storageService]);

  const selectedAvatar = orchestrator.selectedAvatar;

  return {
    state,
    creditsPerEdit: orchestrator.getCreditsPerEdit(),
    selectedAvatar,
    traits: getAllTraits(),
    actions: {
      generate: useCallback(
        (prompt: string, referenceImage?: string) => orchestrator.generate(prompt, referenceImage),
        [orchestrator]
      ),
      edit: useCallback(
        (instruction: string) => orchestrator.edit(instruction),
        [orchestrator]
      ),
      generateBatch: useCallback(
        (items: { prompt: string; referenceImage?: string }[]) =>
          orchestrator.generateBatch(items),
        [orchestrator]
      ),
      runBatch: useCallback(() => orchestrator.runBatch(), [orchestrator]),
      selectAvatar: useCallback(
        (id: string) => orchestrator.selectAvatar(id),
        [orchestrator]
      ),
      deleteAvatar: useCallback(
        (id: string) => orchestrator.deleteAvatar(id),
        [orchestrator]
      ),
      updateAvatar: useCallback(
        (updated: import('../../domain/models/Avatar').Avatar) =>
          orchestrator.updateAvatar(updated),
        [orchestrator]
      ),
      deleteAll: useCallback(() => orchestrator.deleteAll(), [orchestrator]),
      dismissError: useCallback(() => orchestrator.dismissError(), [orchestrator]),
      addTraitToQueue: useCallback(
        (trait: Trait) => {
          const item: QueueItem = {
            id: crypto.randomUUID(),
            type: 'trait',
            label: trait.name,
            prompt: trait.promptSuffix,
            icon: trait.icon,
            traitId: trait.id,
          };
          orchestrator.addTraitToQueue(item);
        },
        [orchestrator]
      ),
      addTextToQueue: useCallback(
        (text: string) => orchestrator.addTextToQueue(text),
        [orchestrator]
      ),
      removeQueueItem: useCallback(
        (id: string) => orchestrator.removeQueueItem(id),
        [orchestrator]
      ),
      setQueue: useCallback(
        (items: QueueItem[]) => orchestrator.setQueue(items),
        [orchestrator]
      ),
      clearQueue: useCallback(() => orchestrator.clearQueue(), [orchestrator]),
      setModel: useCallback(
        (model: string) => orchestrator.setModel(model),
        [orchestrator]
      ),
      changePlan: useCallback(
        (tier: SubscriptionTier) => orchestrator.changePlan(tier),
        [orchestrator]
      ),
      topUpCredits: useCallback(
        (amount: number, costDollars: number) => orchestrator.topUpCredits(amount, costDollars),
        [orchestrator]
      ),
      syncFromFirestore: useCallback(
        () => orchestrator.syncFromFirestore(),
        [orchestrator]
      ),
      resetToDefaults: useCallback(
        () => orchestrator.resetToDefaults(),
        [orchestrator]
      ),
      acceptBatchAvatar: useCallback(
        (job: {
          jobId: string;
          imageUrl: string;
          prompt?: string;
          parentJobId?: string | null;
          collectionId?: string | null;
        }) => orchestrator.acceptBatchAvatar(job),
        [orchestrator]
      ),
      finishActiveBatch: useCallback(
        (batch?: BatchState) => orchestrator.finishActiveBatch(batch),
        [orchestrator]
      ),
      mergeRemoteAvatars: useCallback(
        (avatars: Avatar[]) => orchestrator.mergeRemoteAvatars(avatars),
        [orchestrator]
      ),
      refreshLibrary: useCallback(async () => {
        await orchestrator.flushPendingAvatarSaves();
        const savedAvatars = await storageService.getAllAvatars();
        await orchestrator.hydrate(savedAvatars);
      }, [orchestrator, storageService]),
      repairAndSyncLibrary: useCallback(
        () => orchestrator.repairAndSyncLibrary(),
        [orchestrator]
      ),
    },
    evolutionState: state.evolution,
    getTraitsByCategory,
  };
}
