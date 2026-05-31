/**
 * [LAYER: UI]
 */
// [UI LAYER] Hook — thin wrapper around Core orchestrator, no business logic

import { useState, useEffect, useCallback, useRef } from 'react';
import { AvatarStudioOrchestrator, AvatarStudioState } from '../../core/AvatarStudioOrchestrator';
import { IAiService } from '../../infrastructure/contracts/IAiService';
import { IStorageService } from '../../infrastructure/contracts/IStorageService';
import { Trait, QueueItem } from '../../domain/models/Trait';
import { SubscriptionTier } from '../../domain/models/UserProfile';
import { EvolutionStage, EvolutionState } from '../../domain/state-machines/EvolutionMachine';
import { getAllTraits, getTraitById, getTraitsByCategory } from '../../infrastructure/TraitLibrary';
import { IStorageService as IAvatarStorage } from '../../infrastructure/contracts/IStorageService';
import { Avatar } from '../../domain/models/Avatar';
import { auth } from '../../infrastructure/firebase';
import { onAuthStateChanged } from 'firebase/auth';


export interface UseAvatarStudioResult {
  state: AvatarStudioState;
  selectedAvatar: Avatar | undefined;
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
  };
  evolutionState: EvolutionState;
  getTraitsByCategory: (category: string) => Trait[];
}

export function useAvatarStudio(
  aiService: IAiService,
  storageService: IAvatarStorage
): UseAvatarStudioResult {
  const orchestratorRef = useRef<AvatarStudioOrchestrator | null>(null);

  if (!orchestratorRef.current) {
    orchestratorRef.current = new AvatarStudioOrchestrator(aiService, storageService);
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
    const syncCredits = () => {
      if (document.visibilityState === 'visible' && auth.currentUser) {
        void orchestrator.syncFromFirestore();
      }
    };

    window.addEventListener('focus', syncCredits);
    document.addEventListener('visibilitychange', syncCredits);
    return () => {
      window.removeEventListener('focus', syncCredits);
      document.removeEventListener('visibilitychange', syncCredits);
    };
  }, [orchestrator]);

  const selectedAvatar = orchestrator.selectedAvatar;

  return {
    state,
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
    },
    evolutionState: state.evolution,
    getTraitsByCategory,
  };
}
