/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure state machine — no I/O, no React, no external dependencies

export enum EvolutionStage {
  CONCEPT = 'concept',
  DRAFT = 'draft',
  EVOLVING = 'evolving',
  FINAL = 'final',
}

export type EvolutionEvent =
  | { type: 'REFINE' }
  | { type: 'COMPLETE' }
  | { type: 'RESET' };

type TransitionMap = Record<
  EvolutionStage,
  Partial<Record<EvolutionEvent['type'], EvolutionStage>>
>;

const TRANSITIONS: TransitionMap = {
  [EvolutionStage.CONCEPT]: { REFINE: EvolutionStage.DRAFT },
  [EvolutionStage.DRAFT]: { REFINE: EvolutionStage.EVOLVING, COMPLETE: EvolutionStage.FINAL },
  [EvolutionStage.EVOLVING]: { REFINE: EvolutionStage.EVOLVING, COMPLETE: EvolutionStage.FINAL },
  [EvolutionStage.FINAL]: { RESET: EvolutionStage.CONCEPT },
};

export interface EvolutionState {
  stage: EvolutionStage;
  iteration: number;
}

export function createEvolutionState(
  stage: EvolutionStage = EvolutionStage.CONCEPT
): EvolutionState {
  return { stage, iteration: 0 };
}

export function transitionEvolution(
  state: EvolutionState,
  event: EvolutionEvent
): EvolutionState {
  const nextStage = TRANSITIONS[state.stage]?.[event.type];
  if (!nextStage) {
    throw new Error(
      `Invalid transition: cannot apply '${event.type}' to stage '${state.stage}'`
    );
  }
  return {
    stage: nextStage,
    iteration: event.type === 'REFINE' ? state.iteration + 1 : state.iteration,
  };
}

export function canTransition(
  state: EvolutionState,
  event: EvolutionEvent
): boolean {
  return !!TRANSITIONS[state.stage]?.[event.type];
}