/**
 * [LAYER: DOMAIN]
 */
// [DOMAIN LAYER] Pure business entity — no I/O, no React, no external dependencies

export enum TraitCategory {
  BACKGROUND = 'Background',
  EYES = 'Eyes & Face',
  ACCESSORIES = 'Accessories',
  EFFECTS = 'SFX/VFX',
  STYLE = 'Art Style',
  LIGHTING = 'Cinematic Lighting',
  CAMERA = 'Camera & Lens',
  TEXTURE = 'Skin & Texture',
  ATMOSPHERE = 'Atmosphere',
}

export interface Trait {
  id: string;
  name: string;
  category: TraitCategory;
  promptSuffix: string;
  icon: string;
}

export function createTrait(params: {
  id: string;
  name: string;
  category: TraitCategory;
  promptSuffix: string;
  icon: string;
}): Trait {
  return {
    id: params.id,
    name: params.name,
    category: params.category,
    promptSuffix: params.promptSuffix,
    icon: params.icon,
  };
}

export type QueueItemType = 'trait' | 'text';

export interface QueueItem {
  id: string;
  type: QueueItemType;
  label: string;
  prompt: string;
  icon?: string;
  traitId?: string;
}

export function createQueueItem(params: {
  id: string;
  type: QueueItemType;
  label: string;
  prompt: string;
  icon?: string;
  traitId?: string;
}): QueueItem {
  return {
    id: params.id,
    type: params.type,
    label: params.label,
    prompt: params.prompt,
    icon: params.icon,
    traitId: params.traitId,
  };
}