/**
 * Shared domain types for the Avatar Forge gacha + marketplace systems.
 *
 * Ported from the Elixir typespecs in:
 *   - backend/lib/avatar_backend/gacha/catalog.ex   (@type variation / character_meta / index)
 *   - backend/lib/avatar_backend/gacha/blueprint.ex (@type slot / category_blueprint)
 *   - backend/lib/avatar_backend/gacha/rotation.ex  (banner payload)
 *
 * camelCase JSON shapes returned by the API mirror
 * backend/lib/avatar_backend/gacha/presenter.ex.
 */

export type RarityTier = "ur" | "ssr" | "sr" | "r";

export interface VariationRecipe {
  gachaTier?: string;
  variantKind?: string;
  collectionTier?: number;
  printRun?: { copiesPerCase?: number };
  [key: string]: unknown;
}

export interface Variation {
  id: string;
  name: string;
  recipe: VariationRecipe;
  copiesPerCase: number;
}

export interface CharacterMeta {
  id: string;
  name: string;
  category: string;
  manifestPath: string; // absolute path to the character manifest JSON
  imagePath: string; // absolute path to the reference portrait PNG
  variations: Variation[];
}

export interface CategoryMeta {
  id: string;
  name: string;
  description?: string;
  collection: boolean;
}

export interface BoosterCase {
  boxesPerCase: number;
  packsPerBox: number;
  cardsPerPack: number;
  totalPacks: number;
  totalCards: number;
}

export interface CatalogIndex {
  model: string;
  categories: CategoryMeta[];
  variationDefaults: Variation[];
  boosterCase: BoosterCase;
  characters: CharacterMeta[];
}

export interface BlueprintSlot {
  id: string;
  gachaTier: string;
  variantKind?: string;
  collectionTier?: number;
  copiesPerCase: number;
}

export interface CategoryBlueprint {
  spotlight?: string;
  slots: BlueprintSlot[];
}

export interface Blueprint {
  id: string;
  caseTotal: number;
  expectedVariationsPerCharacter: number;
  categories: Record<string, CategoryBlueprint>;
  slots: BlueprintSlot[];
}

/** A roster/banner character row with live stock status (Rotation.roster_characters). */
export interface BannerCharacter {
  id: string;
  name: string;
  category: string;
  categoryLabel?: string;
  imageUrl: string | null;
  remaining: number;
  capacity: number;
  exhausted: boolean;
  stockLabel: string;
  stockPercent: number;
  status: "live" | "sold_out";
  statusLabel: string;
}

export interface RateTable {
  ur: number;
  ssr: number;
  sr: number;
  r: number;
  label: string;
}

export interface RotationBanner {
  headline: string;
  subheadline: string;
  featuredCategory: string | null;
  featuredCategoryLabel: string | null;
  spotlightCharacterId: string | null;
  spotlightCharacterName: string | null;
  cycleIndex: number;
  cycleTotal: number;
  cycleLabel: string;
  perCycle: number;
  rosterSize: number;
  secondsRemaining: number;
  activeCharacterIds: string[];
  characters: BannerCharacter[];
  pullSummary: {
    liveCollections: number;
    featuredCollections: number;
    featuredSlots: number;
    canPull: boolean;
    statusLabel: string;
    oddsLabel: string;
    rateTable: RateTable;
  };
  poolSummary: {
    featuredSlots: number;
    featuredSlotsLabel: string;
  };
  rateTable: RateTable;
}

export interface RecentPull {
  id: string;
  characterId: string;
  variationId: string;
  displayName: string;
  characterName: string;
  variationName: string;
  imageUrl: string | null;
  collectedAt: string;
  timeAgoLabel: string;
  featuredPull: boolean;
}

export interface LiveStats {
  cardsRemaining: number;
  totalCards: number;
  characters: number;
  featuredLive: number;
  pullsToday: number;
}

/** Authenticated user resolved from the Firebase session cookie. */
export interface SessionUser {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}
