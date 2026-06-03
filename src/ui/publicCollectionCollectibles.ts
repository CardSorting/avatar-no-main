import type { PublicCollectionMember } from './publicCollections';

/** Gacha rarity bands (industry UR → R ladder). */
export type GachaTier = 'ur' | 'ssr' | 'sr' | 'r';

export type GachaTrait = {
  label: string;
  value: string;
  tag?: string;
};

export type GachaRateRow = {
  tier: GachaTier;
  code: string;
  title: string;
  description: string;
  rateLabel: string;
};

/** Legend row for banner headers (Genshin / FGO style color key). */
export const GACHA_TIER_LEGEND: ReadonlyArray<{
  tier: GachaTier;
  code: string;
  label: string;
  hint: string;
}> = [
  { tier: 'ur', code: 'UR', label: 'Main', hint: 'One per set' },
  { tier: 'ssr', code: 'SSR', label: 'Super rare', hint: 'Hard to find' },
  { tier: 'sr', code: 'SR', label: 'Rare', hint: 'Uncommon' },
  { tier: 'r', code: 'R', label: 'Common', hint: 'Most common' },
];

/** Plain-language onboarding steps above the gallery grid. */
export const GACHA_HELP_STEPS: ReadonlyArray<{ title: string; body: string }> = [
  { title: 'Pick a character', body: 'Tap any portrait in the grid below.' },
  { title: 'Check rarity', body: 'See stars, colors, and how rare they are.' },
  { title: 'Save or share', body: 'Bookmark the banner or send a link to friends.' },
];

export type GachaPullProfile = {
  tier: GachaTier;
  tierCode: string;
  tierPlainName: string;
  tierBlurb: string;
  stars: number;
  bannerTag: string;
  dropRateLabel: string;
  dropRatePct: number;
  hook: string;
  traits: GachaTrait[];
  isNewPull: boolean;
  poolLabel: string;
  browseLabel: string;
  setSizeLabel: string;
  rateGuide: GachaRateRow[];
  scarcityLabel: string;
  compareHint: string;
};

function tierForVariant(variantCount: number, variantOrdinal: number): GachaTier {
  if (variantCount <= 1) return 'ssr';
  if (variantOrdinal <= 1) return 'ssr';
  if (variantCount <= 4) return 'sr';
  if (variantOrdinal <= Math.max(1, Math.ceil(variantCount * 0.25))) return 'sr';
  return 'r';
}

export function resolveMemberGachaTier(
  member: PublicCollectionMember,
  globalIndex: number,
  memberCount: number,
  variantCount: number,
  allMembers: PublicCollectionMember[]
): GachaTier {
  if (member.gachaTier) return member.gachaTier;
  if (member.role === 'base') return 'ur';
  const variantOrdinal =
    allMembers.filter((m) => m.role === 'variant').findIndex((m) => m.id === member.id) + 1;
  return tierForVariant(variantCount, variantOrdinal);
}

function tierCode(tier: GachaTier): string {
  switch (tier) {
    case 'ur':
      return 'UR';
    case 'ssr':
      return 'SSR';
    case 'sr':
      return 'SR';
    default:
      return 'R';
  }
}

function tierPlainName(tier: GachaTier): string {
  switch (tier) {
    case 'ur':
      return 'Main character';
    case 'ssr':
      return 'Super rare';
    case 'sr':
      return 'Rare';
    default:
      return 'Common';
  }
}

function scarcityLabel(tier: GachaTier): string {
  switch (tier) {
    case 'ur':
      return 'Rarest in banner';
    case 'ssr':
      return 'Very rare';
    case 'sr':
      return 'Uncommon';
    default:
      return 'Easy to find';
  }
}

function tierBlurb(tier: GachaTier, isBase: boolean): string {
  if (isBase) return 'The signature avatar for this banner — only one exists.';
  switch (tier) {
    case 'ssr':
      return 'A standout style with a very low chance in this banner.';
    case 'sr':
      return 'A special variant — harder to browse past than common styles.';
    default:
      return 'A standard variant — great for filling out your gallery.';
  }
}

function starsForTier(tier: GachaTier): number {
  switch (tier) {
    case 'ur':
      return 5;
    case 'ssr':
      return 4;
    case 'sr':
      return 3;
    default:
      return 2;
  }
}

function bannerTag(tier: GachaTier, isNewPull: boolean): string {
  if (isNewPull) return 'NEW';
  if (tier === 'ur' || tier === 'ssr') return 'FEATURED';
  return 'IN POOL';
}

function formatDropRate(oneOf: number): { label: string; pct: number } {
  const pct = oneOf > 0 ? (1 / oneOf) * 100 : 100;
  const rounded =
    pct >= 10 ? pct.toFixed(1) : pct >= 1 ? pct.toFixed(2) : pct < 0.01 ? '<0.01' : pct.toFixed(2);
  return {
    label: typeof rounded === 'string' && rounded.startsWith('<') ? rounded : `${rounded}%`,
    pct: Math.min(100, Math.max(0.5, pct)),
  };
}

function countTiersInPool(
  allMembers: PublicCollectionMember[],
  memberCount: number,
  variantCount: number
): Record<GachaTier, number> {
  const counts: Record<GachaTier, number> = { ur: 0, ssr: 0, sr: 0, r: 0 };
  allMembers.forEach((m, i) => {
    const tier = resolveMemberGachaTier(m, i, memberCount, variantCount, allMembers);
    counts[tier] += 1;
  });
  return counts;
}

/** Standard banner rate guide (approximate pool disclosure). */
export function buildBannerRateGuide(
  memberCount: number,
  variantCount: number,
  allMembers: PublicCollectionMember[]
): GachaRateRow[] {
  const counts = countTiersInPool(allMembers, memberCount, variantCount);
  const tierMeta: Array<{ tier: GachaTier; title: string; description: string }> = [
    { tier: 'ur', title: 'Main character', description: 'The hero avatar for this collection' },
    { tier: 'ssr', title: 'Super rare styles', description: 'Top-tier variant looks' },
    { tier: 'sr', title: 'Rare styles', description: 'Mid-tier variant looks' },
    { tier: 'r', title: 'Common styles', description: 'Standard variant looks' },
  ];

  return tierMeta.map(({ tier, title, description }) => {
    const count = counts[tier];
    const rate = formatDropRate(count > 0 ? memberCount / count : memberCount);
    return {
      tier,
      code: tierCode(tier),
      title,
      description,
      rateLabel: count === 0 ? '—' : `${rate.label} · ${count} in pool`,
    };
  });
}

/** Snapshot for gallery tiles (badge + code). */
export function getMemberGachaSnapshot(
  member: PublicCollectionMember,
  globalIndex: number,
  memberCount: number,
  variantCount: number,
  allMembers: PublicCollectionMember[]
): { tier: GachaTier; tierCode: string; tierPlainName: string } {
  const tier = resolveMemberGachaTier(member, globalIndex, memberCount, variantCount, allMembers);
  return { tier, tierCode: tierCode(tier), tierPlainName: tierPlainName(tier) };
}

/** Full pull detail for the character modal (no prompts). */
export function buildGachaPullProfile(
  member: PublicCollectionMember,
  globalIndex: number,
  memberCount: number,
  variantCount: number,
  likesCount: number,
  allMembers: PublicCollectionMember[],
  browseIndex?: number,
  browseTotal?: number
): GachaPullProfile {
  const isBase = member.role === 'base';
  const tier = resolveMemberGachaTier(member, globalIndex, memberCount, variantCount, allMembers);
  const poolSize = isBase ? memberCount : variantCount;
  const drop = formatDropRate(poolSize);

  const sortedByAge = [...allMembers].sort((a, b) => a.createdAt - b.createdAt);
  const mintRank = sortedByAge.findIndex((m) => m.id === member.id) + 1;
  const isNewPull = mintRank > 0 && mintRank <= Math.min(3, memberCount);

  const editionSerial = isBase ? 'MAIN-00' : `VAR-${String(globalIndex).padStart(2, '0')}`;
  const savesLabel =
    likesCount === 0
      ? 'No saves yet'
      : likesCount === 1
        ? '1 person saved this'
        : `${likesCount} people saved this`;

  const traits: GachaTrait[] = [
    {
      label: 'Type',
      value: isBase ? 'Main character' : 'Style variant',
      tag: isBase ? 'Only one' : `${variantCount} variants`,
    },
    {
      label: 'Number',
      value: editionSerial,
      tag: `1 of ${poolSize} in tier`,
    },
    {
      label: 'Banner size',
      value: `${memberCount} characters`,
      tag: `${variantCount} variants`,
    },
    {
      label: 'Added',
      value: new Date(member.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      tag: isNewPull ? 'New to banner' : undefined,
    },
    {
      label: 'Popularity',
      value: savesLabel,
      tag: likesCount >= 10 ? 'Popular' : undefined,
    },
  ];

  let hook: string;
  if (tier === 'ur') {
    hook =
      'This is the main character for the set. Tap the arrows to see every style, then save the banner you like.';
  } else if (tier === 'ssr') {
    hook = `Super rare style — about ${drop.label} of characters in this tier are this rare. Save or share to support the creator.`;
  } else if (tier === 'sr') {
    hook = `Rare style in a ${memberCount}-character banner. Browse the rest to find the main character.`;
  } else {
    hook = 'Common style — easy to find while browsing. Save the full banner to come back later.';
  }

  const browseLabel =
    browseIndex != null && browseTotal != null
      ? `Character ${browseIndex} of ${browseTotal}`
      : `Character ${globalIndex + 1} of ${memberCount}`;

  const compareHint =
    tier === 'ur'
      ? 'There is only one main character in this banner.'
      : tier === 'ssr'
        ? `Only a few characters share ${tierCode(tier)} rarity here.`
        : tier === 'sr'
          ? 'More common than SSR, but still special.'
          : 'Most characters you browse will look like this.';

  return {
    tier,
    tierCode: tierCode(tier),
    tierPlainName: tierPlainName(tier),
    tierBlurb: tierBlurb(tier, isBase),
    stars: starsForTier(tier),
    bannerTag: bannerTag(tier, isNewPull),
    dropRateLabel: drop.label,
    dropRatePct: drop.pct,
    hook,
    traits,
    isNewPull,
    poolLabel: 'Character banner',
    browseLabel,
    setSizeLabel: `${memberCount} characters in this banner`,
    rateGuide: buildBannerRateGuide(memberCount, variantCount, allMembers),
    scarcityLabel: scarcityLabel(tier),
    compareHint,
  };
}

export function gachaTierClass(tier: GachaTier): string {
  return `gacha-sheet--${tier}`;
}
