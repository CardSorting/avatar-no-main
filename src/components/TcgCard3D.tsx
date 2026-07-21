"use client";

import { useState, useRef, type PointerEvent } from "react";
import { AvatarImage } from "./AvatarImage";
import type { RarityTier } from "@/lib/types";
import { TCG_TIER_THEMES, getTcgCardStats, type FoilFinish } from "@/lib/tcg/card-spec";
import { playCardFlipSound, playFoilShimmerSound } from "@/lib/tcg/tcg-audio";

interface TcgCard3DProps {
  avatarUrl: string | null;
  characterName: string;
  variationName: string;
  tier: RarityTier;
  collectibleId: string;
  foilFinish?: FoilFinish;
  isPsaSlab?: boolean;
  className?: string;
  isFlipped?: boolean;
  onFlipToggle?: () => void;
}

export function TcgCard3D({
  avatarUrl,
  characterName,
  variationName,
  tier,
  collectibleId,
  foilFinish,
  isPsaSlab = false,
  className = "",
  isFlipped = false,
  onFlipToggle,
}: TcgCard3DProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [rotate, setRotate] = useState({ x: 0, y: 0 });
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  const theme = TCG_TIER_THEMES[tier] || TCG_TIER_THEMES.r;
  const stats = getTcgCardStats(tier, collectibleId || characterName);
  const activeFoilClass = `tcg-foil-${foilFinish || theme.defaultFoil}`;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const rotateX = ((y - centerY) / centerY) * -16;
    const rotateY = ((x - centerX) / centerX) * 16;

    const glareX = (x / rect.width) * 100;
    const glareY = (y / rect.height) * 100;

    setRotate({ x: rotateX, y: rotateY });
    setGlare({ x: glareX, y: glareY, opacity: 0.5 });

    if (Math.random() < 0.05) {
      playFoilShimmerSound();
    }
  };

  const handlePointerLeave = () => {
    setRotate({ x: 0, y: 0 });
    setGlare({ x: 50, y: 50, opacity: 0 });
  };

  const handleCardClick = () => {
    playCardFlipSound();
    if (onFlipToggle) onFlipToggle();
  };

  const cardContent = (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`preserve-3d relative aspect-[7/10] w-full ${
        isPsaSlab ? "max-w-[20rem]" : "max-w-[22rem]"
      } cursor-pointer rounded-2xl transition-transform duration-200 ease-out shadow-2xl`}
      style={{
        transform: `rotateX(${rotate.x}deg) rotateY(${rotate.y + (isFlipped ? 180 : 0)}deg) scale(1.02)`,
        transformStyle: "preserve-3d",
      }}
      onClick={handleCardClick}
    >
      {/* FRONT OF CARD */}
      <div
        className="backface-hidden absolute inset-0 flex flex-col overflow-hidden rounded-2xl p-3 shadow-2xl"
        style={{
          background: theme.bgGradient,
          border: `3px solid ${theme.borderColor}`,
          boxShadow: `0 0 35px ${theme.borderGlow}`,
        }}
      >
        {/* Ornate Metallic Corner Filigree Brackets */}
        <div className="pointer-events-none absolute left-1 top-1 h-3 w-3 border-l-2 border-t-2" style={{ borderColor: theme.borderColor }} />
        <div className="pointer-events-none absolute right-1 top-1 h-3 w-3 border-r-2 border-t-2" style={{ borderColor: theme.borderColor }} />
        <div className="pointer-events-none absolute left-1 bottom-1 h-3 w-3 border-l-2 border-b-2" style={{ borderColor: theme.borderColor }} />
        <div className="pointer-events-none absolute right-1 bottom-1 h-3 w-3 border-r-2 border-b-2" style={{ borderColor: theme.borderColor }} />

        {/* Dynamic Light Glare & Specular Reflection Layer */}
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-200 z-30"
          style={{
            background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.55) 0%, rgba(255,215,0,0.2) 30%, transparent 65%)`,
            opacity: glare.opacity,
          }}
        />

        {/* Dynamic Pointer-Reactive Foil Layer */}
        <div
          className={`pointer-events-none absolute inset-0 opacity-55 ${activeFoilClass}`}
          style={{
            ["--foil-x" as string]: `${glare.x}%`,
            ["--foil-y" as string]: `${glare.y}%`,
          }}
        />

        {/* Inner Border Frame */}
        <div
          className="relative flex h-full flex-col rounded-xl p-2.5 z-10"
          style={{ border: `1px solid ${theme.accentColor}50` }}
        >
          {/* Header with Mana Gem & Rarity */}
          <div className="flex items-center gap-2">
            {/* Mana Gem (Top Left) */}
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white font-black text-sm text-white shadow-lg"
              style={{
                background: theme.accentColor,
                boxShadow: `0 0 12px ${theme.accentColor}`,
              }}
            >
              {stats.manaCost}
            </div>

            {/* Header Pill */}
            <div
              className="flex flex-1 items-center justify-between rounded-lg px-2.5 py-1.5 border shadow-sm"
              style={{
                background: theme.cardHeaderBg,
                borderColor: `${theme.borderColor}80`,
              }}
            >
              <div className="truncate pr-1">
                <h3 className="truncate text-sm font-black text-white tracking-wide">{characterName}</h3>
                <p className="text-[9px] text-gray-300 uppercase tracking-widest">{stats.archetype}</p>
              </div>
              <div
                className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-black tracking-wider ${theme.badgeBg} ${theme.badgeText} shadow-md`}
              >
                {tier.toUpperCase()}
              </div>
            </div>
          </div>

          {/* Avatar Artwork Display Window */}
          <div
            className="relative my-2 aspect-square w-full overflow-hidden rounded-lg bg-black border-2 shadow-inner"
            style={{ borderColor: `${theme.borderColor}a0` }}
          >
            <AvatarImage
              src={avatarUrl}
              alt={characterName}
              sizes="(max-width: 640px) 90vw, 340px"
              className="object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

            {/* Sub-banner */}
            <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between rounded bg-black/75 px-2 py-0.5 backdrop-blur-xs border border-white/10 text-[10px]">
              <span className="truncate font-semibold text-white">❖ {variationName}</span>
              <span className="font-mono text-gold">{stats.rarityStars}</span>
            </div>
          </div>

          {/* Stats & Passive Ability Box */}
          <div
            className="flex flex-1 flex-col justify-between rounded-lg p-2 text-xs border"
            style={{
              background: theme.statBoxBg,
              borderColor: `${theme.borderColor}60`,
            }}
          >
            {/* ATK / DEF / SPD Triple Stat Grid */}
            <div className="grid grid-cols-3 gap-1 text-center font-bold">
              <div className="rounded bg-black/50 py-0.5 border border-white/5">
                <span className="block text-[8px] uppercase text-gray-400">ATK</span>
                <span className="text-white text-xs">{stats.power.toLocaleString()}</span>
              </div>
              <div className="rounded bg-black/50 py-0.5 border border-white/5">
                <span className="block text-[8px] uppercase text-gray-400">DEF</span>
                <span className="text-white text-xs">{stats.defense.toLocaleString()}</span>
              </div>
              <div className="rounded bg-black/50 py-0.5 border border-white/5">
                <span className="block text-[8px] uppercase text-gray-400">SPD</span>
                <span className="text-xs" style={{ color: theme.accentColor }}>{stats.speed}</span>
              </div>
            </div>

            {/* Passive Ability Box */}
            <div className="my-1 rounded bg-black/40 p-1.5 border border-white/5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold" style={{ color: theme.primaryColor }}>
                  ⚡ {stats.abilityName}
                </p>
                <span className="text-[8px] font-mono text-gray-400">{stats.rarityPercentile}</span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[9px] text-gray-300">
                {stats.abilityDesc}
              </p>
            </div>

            {/* Serial & Edition Line */}
            <div className="flex items-center justify-between border-t border-white/10 pt-1 text-[8px] font-mono text-gray-400">
              <span>{stats.editionBadge}</span>
              <div className="flex items-center gap-1">
                <span>{stats.serialNumber}</span>
                <span className="rounded bg-gradient-to-r from-gold via-rose-500 to-purple-500 px-1 font-bold text-[7px] text-black shadow">
                  ❖ FOIL
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BACK OF CARD (GALX CARD BACK) */}
      <div
        className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col items-center justify-center overflow-hidden rounded-2xl p-4 text-center shadow-2xl border-4 border-gold"
        style={{
          background: "radial-gradient(circle at center, #2c174d 0%, #0f081c 60%, #05020a 100%)",
          boxShadow: "0 0 35px rgba(255, 215, 0, 0.4)",
        }}
      >
        <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border-2 border-neon/50 p-4 bg-black/20">
          <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-gold bg-purple-950/80 shadow-glow animate-pulse">
            <span className="text-5xl text-gold">❖</span>
          </div>
          <h3 className="mt-4 text-2xl font-black tracking-widest text-white">GALX</h3>
          <p className="mt-1 text-xs font-semibold tracking-widest text-neonSoft uppercase">
            Official Trading Card
          </p>
          <div className="mt-6 rounded-full bg-gold/10 px-4 py-1.5 border border-gold/30 text-[10px] font-mono text-gold">
            TAP TO FLIP FRONT
          </div>
        </div>
      </div>
    </div>
  );

  if (!isPsaSlab) {
    return <div className={`perspective-1000 select-none ${className}`}>{cardContent}</div>;
  }

  // SIMULATED GAL GRADED SLAB WRAPPER
  return (
    <div className={`perspective-1000 select-none ${className}`}>
      <div
        className="relative flex flex-col items-center rounded-3xl p-3 shadow-2xl transition-all"
        style={{
          background: "linear-gradient(145deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.05))",
          border: "8px solid rgba(255, 255, 255, 0.25)",
          boxShadow: "0 0 45px rgba(0, 0, 0, 0.9), inset 0 0 15px rgba(255, 255, 255, 0.3)",
          backdropFilter: "blur(10px)",
        }}
      >
        {/* GAL Certification Red Label Header */}
        <div className="mb-3.5 w-full rounded-lg border-2 border-red-500/80 bg-gradient-to-r from-red-600 via-rose-600 to-red-700 p-2.5 text-white shadow-md">
          <div className="flex items-center justify-between border-b border-white/20 pb-1">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-white px-1.5 py-0.5 text-xs font-black text-red-600 shadow">GAL</span>
              <span className="text-[10px] font-bold text-red-100">{stats.galInfo.setBrand}</span>
            </div>
            <span className="text-[10px] font-mono font-bold text-amber-200"># {stats.galInfo.certNumber}</span>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-xs">
            <div className="truncate pr-2">
              <p className="truncate font-black text-white">{characterName.toUpperCase()}</p>
              <p className="text-[9px] font-semibold text-red-200">{stats.editionBadge}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[9px] font-bold text-red-200 uppercase">{stats.galInfo.grade}</p>
              <p className="text-base font-black text-amber-300 drop-shadow">{stats.galInfo.gradeScore}</p>
            </div>
          </div>

          {/* Barcode Strip */}
          <div className="mt-1 flex h-4 items-center justify-center rounded bg-white/95 px-2">
            <div className="h-2.5 w-full bg-[repeating-linear-gradient(90deg,#000_0_2px,transparent_2px_4px,#000_4px_7px)] opacity-90" />
          </div>
        </div>

        {/* Enclosed Card */}
        <div className="p-1 rounded-xl bg-black/40 border border-white/20 shadow-inner">
          {cardContent}
        </div>
      </div>
    </div>
  );
}
