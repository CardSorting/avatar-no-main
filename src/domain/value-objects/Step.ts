/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure value object — no I/O, no React, no external dependencies

export enum StudioStep {
  IDEATION = 'ideation',
  EDITOR = 'editor',
  COLLECTION = 'collection',
  EVOLUTION = 'evolution',
  SEQUENCER = 'sequencer',
  SAAS = 'saas',
}

export const STUDIO_STEP_ORDER: StudioStep[] = [
  StudioStep.IDEATION,
  StudioStep.EDITOR,
  StudioStep.COLLECTION,
  StudioStep.EVOLUTION,
  StudioStep.SEQUENCER,
  StudioStep.SAAS,
];

export function getNextStep(current: StudioStep): StudioStep | null {
  const idx = STUDIO_STEP_ORDER.indexOf(current);
  return idx >= 0 && idx < STUDIO_STEP_ORDER.length - 1
    ? STUDIO_STEP_ORDER[idx + 1]
    : null;
}

export function getPrevStep(current: StudioStep): StudioStep | null {
  const idx = STUDIO_STEP_ORDER.indexOf(current);
  return idx > 0 ? STUDIO_STEP_ORDER[idx - 1] : null;
}

export function isValidStepTransition(from: StudioStep, to: StudioStep): boolean {
  const fromIdx = STUDIO_STEP_ORDER.indexOf(from);
  const toIdx = STUDIO_STEP_ORDER.indexOf(to);
  return toIdx >= 0 && Math.abs(toIdx - fromIdx) === 1;
}