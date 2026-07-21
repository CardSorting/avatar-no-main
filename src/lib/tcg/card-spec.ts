import type { RarityTier } from "../types";

export type FoilFinish = "prismatic" | "cosmic" | "diamond" | "matte";

export interface GalGradingInfo {
  certNumber: string;
  grade: string;
  gradeScore: string;
  cardYear: string;
  setBrand: string;
  labelRedHeader: string;
  barcodeSvg: string;
}

export interface TcgCardStats {
  power: number;
  defense: number;
  speed: number;
  manaCost: number;
  element: "Ether" | "Solar" | "Cyber" | "Void" | "Volt";
  elementRune: string;
  archetype: string;
  rarityStars: string;
  badgeLabel: string;
  editionBadge: string;
  serialNumber: string;
  abilityName: string;
  abilityDesc: string;
  collectorGrade: string;
  rarityPercentile: string;
  psaInfo: GalGradingInfo;
  galInfo: GalGradingInfo;
}

export interface TcgTierTheme {
  tier: RarityTier;
  label: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
  borderGlow: string;
  bgGradient: string;
  cardHeaderBg: string;
  statBoxBg: string;
  defaultFoil: FoilFinish;
  primaryColor: string;
  accentColor: string;
  flavorText: string;
}

export const TCG_TIER_THEMES: Record<RarityTier, TcgTierTheme> = {
  ur: {
    tier: "ur",
    label: "Ultra Rare",
    badgeBg: "bg-gradient-to-r from-amber-400 via-rose-500 to-purple-600",
    badgeText: "text-amber-100",
    borderColor: "#ffd700",
    borderGlow: "rgba(255, 215, 0, 0.65)",
    bgGradient: "linear-gradient(135deg, #1d092d 0%, #0d0614 50%, #361706 100%)",
    cardHeaderBg: "linear-gradient(90deg, #421d03 0%, #541932 50%, #320b42 100%)",
    statBoxBg: "rgba(38, 14, 28, 0.9)",
    defaultFoil: "prismatic",
    primaryColor: "#ffd700",
    accentColor: "#ff5ca8",
    flavorText: "Legendary ascended avatar forged with primal ether energy. Possesses ultimate resonance across dimensions.",
  },
  ssr: {
    tier: "ssr",
    label: "Secret Super Rare",
    badgeBg: "bg-gradient-to-r from-purple-500 via-indigo-500 to-cyan-400",
    badgeText: "text-purple-100",
    borderColor: "#c084fc",
    borderGlow: "rgba(192, 132, 252, 0.55)",
    bgGradient: "linear-gradient(135deg, #0e0d26 0%, #15102e 50%, #061e30 100%)",
    cardHeaderBg: "linear-gradient(90deg, #1e133d 0%, #2a1b4e 50%, #0e2938 100%)",
    statBoxBg: "rgba(20, 16, 40, 0.9)",
    defaultFoil: "cosmic",
    primaryColor: "#c084fc",
    accentColor: "#38bdf8",
    flavorText: "Synthesized in deep orbit archives. Emits a high-frequency crystalline pulse during matrix shifts.",
  },
  sr: {
    tier: "sr",
    label: "Super Rare",
    badgeBg: "bg-gradient-to-r from-cyan-500 to-blue-600",
    badgeText: "text-cyan-100",
    borderColor: "#38bdf8",
    borderGlow: "rgba(56, 189, 248, 0.45)",
    bgGradient: "linear-gradient(135deg, #091a24 0%, #0a131f 50%, #0a2533 100%)",
    cardHeaderBg: "linear-gradient(90deg, #0d2c3d 0%, #0f374d 100%)",
    statBoxBg: "rgba(12, 30, 42, 0.9)",
    defaultFoil: "diamond",
    primaryColor: "#38bdf8",
    accentColor: "#818cf8",
    flavorText: "Tactical cybernetic frame engineered with precision alloy plating and neural dampeners.",
  },
  r: {
    tier: "r",
    label: "Rare",
    badgeBg: "bg-gradient-to-r from-slate-600 to-emerald-700",
    badgeText: "text-slate-200",
    borderColor: "#475569",
    borderGlow: "rgba(148, 163, 184, 0.3)",
    bgGradient: "linear-gradient(135deg, #0f172a 0%, #0b1320 50%, #0d1f1c 100%)",
    cardHeaderBg: "linear-gradient(90deg, #1e293b 0%, #132e2b 100%)",
    statBoxBg: "rgba(15, 23, 42, 0.9)",
    defaultFoil: "matte",
    primaryColor: "#94a3b8",
    accentColor: "#34d399",
    flavorText: "Standard field unit equipped with core matrix modules and emergency shields.",
  },
};

function hashSeed(seedStr: string): number {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash << 5) - hash + seedStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

const ABILITIES: Array<{ name: string; desc: string }> = [
  { name: "Primal Overdrive", desc: "When summoned, boost all friendly units by +1200 PWR for 2 turns." },
  { name: "Ether Resonance", desc: "Reflects 20% of incoming physical damage as elemental spell recoil." },
  { name: "Quantum Phase", desc: "Ignores the first counter-attack each combat phase." },
  { name: "Solar Flare", desc: "Blinds opponent frontline, lowering their defense by 15%." },
  { name: "Void Matrix", desc: "Draws 1 additional avatar card when entering the combat field." },
];

const RUNES: Record<TcgCardStats["element"], string> = {
  Ether: "🌀",
  Solar: "☀️",
  Cyber: "⚙️",
  Void: "🌌",
  Volt: "⚡",
};

export function getTcgCardStats(tier: RarityTier = "r", idSeed: string = "default"): TcgCardStats {
  const hash = hashSeed(idSeed);
  const elements: Array<TcgCardStats["element"]> = ["Ether", "Solar", "Cyber", "Void", "Volt"];
  const element = elements[hash % elements.length];

  let basePower = 4000;
  let baseDef = 3500;
  let baseSpeed = 120;
  let manaCost = 3;
  let stars = "★★";
  let badge = "R";
  let edition = "UNLIMITED EDITION";
  let grade = "MINT";
  let gradeScore = "9";
  let percentile = "TOP 18.5%";

  if (tier === "ur") {
    basePower = 9400;
    baseDef = 9000;
    baseSpeed = 240;
    manaCost = 8;
    stars = "★★★★★";
    badge = "UR ★★★★★";
    edition = "1ST EDITION PRISMATIC FOIL";
    grade = "GEM MT";
    gradeScore = "10";
    percentile = "TOP 0.8%";
  } else if (tier === "ssr") {
    basePower = 7900;
    baseDef = 7400;
    baseSpeed = 195;
    manaCost = 6;
    stars = "★★★★";
    badge = "SSR ★★★★";
    edition = "LIMITED SECRET RARE";
    grade = "GEM MT";
    gradeScore = "10";
    percentile = "TOP 3.2%";
  } else if (tier === "sr") {
    basePower = 6200;
    baseDef = 5800;
    baseSpeed = 160;
    manaCost = 4;
    stars = "★★★";
    badge = "SR ★★★";
    edition = "SUPER RARE CHROME";
    grade = "MINT";
    gradeScore = "9";
    percentile = "TOP 8.5%";
  }

  const power = basePower + (hash % 600);
  const defense = baseDef + ((hash >> 3) % 550);
  const speed = baseSpeed + ((hash >> 2) % 35);
  const serialNo = `GALX-${tier.toUpperCase()}-${(hash % 9000 + 1000)}`;
  const certNumber = `${Math.floor(hash % 80000000 + 10000000)}`;

  const archetypes = ["Nexus Avatar", "Ether Walker", "Cyber Samurai", "Solar Weaver", "Void Monarch"];
  const archetype = archetypes[(hash >> 2) % archetypes.length];
  const ability = ABILITIES[(hash >> 1) % ABILITIES.length];

  const galGrading: GalGradingInfo = {
    certNumber,
    grade,
    gradeScore,
    cardYear: "2026",
    setBrand: "GAL GRADED AVATAR SERIES",
    labelRedHeader: "GAL",
    barcodeSvg: certNumber,
  };

  return {
    power,
    defense,
    speed,
    manaCost,
    element,
    elementRune: RUNES[element],
    archetype,
    rarityStars: stars,
    badgeLabel: badge,
    editionBadge: edition,
    serialNumber: serialNo,
    abilityName: ability.name,
    abilityDesc: ability.desc,
    collectorGrade: `GAL ${gradeScore} ${grade}`,
    rarityPercentile: percentile,
    psaInfo: galGrading,
    galInfo: galGrading,
  };
}
