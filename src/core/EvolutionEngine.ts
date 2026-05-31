/**
 * [LAYER: CORE]
 */
// [CORE LAYER] Evolution orchestrator — coordinates evolution state machine with AI service

import {
  EvolutionStage,
  EvolutionState,
  createEvolutionState,
  transitionEvolution,
  canTransition,
  EvolutionEvent,
} from '../domain/state-machines/EvolutionMachine';
import { Avatar, createAvatar } from '../domain/models/Avatar';
import { IAiService } from '../infrastructure/contracts/IAiService';
import { IStorageService } from '../infrastructure/contracts/IStorageService';

export class EvolutionEngine {
  private _state: EvolutionState = createEvolutionState();

  constructor(
    private aiService: IAiService,
    private storageService: IStorageService
  ) {}

  get state(): EvolutionState {
    return this._state;
  }

  can(event: EvolutionEvent): boolean {
    return canTransition(this._state, event);
  }

  async evolve(
    avatar: Avatar,
    refinementPrompt: string,
    model?: string
  ): Promise<Avatar | null> {
    const refineEvent: EvolutionEvent = { type: 'REFINE' };
    if (!this.can(refineEvent)) return null;

    try {
      const result = await this.aiService.editAvatar(
        avatar.imageData,
        refinementPrompt,
        model
      );

      const evolvedAvatar = createAvatar({
        id: crypto.randomUUID(),
        imageData: result.imageUrl,
        prompt: refinementPrompt,
        parentId: avatar.id,
      });

      await this.storageService.saveAvatar(evolvedAvatar);
      this._state = transitionEvolution(this._state, refineEvent);

      return evolvedAvatar;
    } catch {
      return null;
    }
  }

  async complete(avatar: Avatar, model?: string): Promise<Avatar | null> {
    const completeEvent: EvolutionEvent = { type: 'COMPLETE' };
    if (!this.can(completeEvent)) return null;

    try {
      const finalPrompt = 'Polish and finalize the image with cinematic quality';
      const result = await this.aiService.editAvatar(
        avatar.imageData,
        finalPrompt,
        model
      );

      const finalizedAvatar = createAvatar({
        id: crypto.randomUUID(),
        imageData: result.imageUrl,
        prompt: finalPrompt,
        parentId: avatar.id,
        category: 'Favorites',
      });

      await this.storageService.saveAvatar(finalizedAvatar);
      this._state = transitionEvolution(this._state, completeEvent);

      return finalizedAvatar;
    } catch {
      return null;
    }
  }

  reset(): void {
    this._state = createEvolutionState();
  }
}