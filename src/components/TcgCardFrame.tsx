"use client";

import { useState } from "react";
import { TcgCard3D } from "./TcgCard3D";
import { AvatarImage } from "./AvatarImage";
import type { RarityTier } from "@/lib/types";
import type { FoilFinish } from "@/lib/tcg/card-spec";
import { downloadTcgCardPng, downloadAvatarPng, copyCardToClipboard } from "@/lib/tcg/card-canvas";
import {
  playDownloadSound,
  playCardFlipSound,
  playFoilShimmerSound,
  setTcgSoundEnabled,
  isTcgSoundEnabled,
} from "@/lib/tcg/tcg-audio";

interface TcgCardFrameProps {
  avatarUrl: string | null;
  characterName: string;
  variationName: string;
  tier: RarityTier;
  collectibleId: string;
  initialViewMode?: "card" | "avatar";
  showActions?: boolean;
  className?: string;
}

export function TcgCardFrame({
  avatarUrl,
  characterName,
  variationName,
  tier,
  collectibleId,
  initialViewMode = "card",
  showActions = true,
  className = "",
}: TcgCardFrameProps) {
  const [viewMode, setViewMode] = useState<"card" | "avatar">(initialViewMode);
  const [selectedFoil, setSelectedFoil] = useState<FoilFinish | undefined>(undefined);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isPsaSlab, setIsPsaSlab] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isTcgSoundEnabled());
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [downloadingAvatar, setDownloadingAvatar] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setTcgSoundEnabled(next);
    if (next) playFoilShimmerSound();
  };

  const handleDownloadCard = async (side: "front" | "back" = "front") => {
    if (!avatarUrl) return;
    setDownloadingCard(true);
    playDownloadSound();
    try {
      await downloadTcgCardPng({
        avatarUrl,
        characterName,
        variationName,
        tier,
        collectibleId,
        side,
        isPsaSlab,
      });
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleCopyClipboard = async () => {
    if (!avatarUrl) return;
    const success = await copyCardToClipboard({
      avatarUrl,
      characterName,
      variationName,
      tier,
      collectibleId,
      side: isFlipped ? "back" : "front",
      isPsaSlab,
    });
    if (success) {
      playDownloadSound();
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownloadAvatar = async () => {
    if (!avatarUrl) return;
    setDownloadingAvatar(true);
    playDownloadSound();
    try {
      await downloadAvatarPng(avatarUrl, characterName);
    } finally {
      setDownloadingAvatar(false);
    }
  };

  const handleFoilSelect = (finish: FoilFinish) => {
    setSelectedFoil(finish);
    playFoilShimmerSound();
  };

  return (
    <div className={`flex flex-col items-center gap-4 ${className}`}>
      {/* Top Controls Toolbar */}
      {showActions && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* Mode Switcher */}
          <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/50 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setViewMode("card")}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                viewMode === "card"
                  ? "bg-gradient-to-r from-neon to-neonSoft text-white shadow-glow"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <span>🎴</span>
              <span>TCG Card Frame</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("avatar")}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                viewMode === "avatar"
                  ? "bg-gradient-to-r from-neon to-neonSoft text-white shadow-glow"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              <span>🖼️</span>
              <span>Raw Avatar</span>
            </button>
          </div>

          {viewMode === "card" && (
            <>
              {/* Simulated GAL Graded Slab Toggle */}
              <button
                type="button"
                onClick={() => {
                  playFoilShimmerSound();
                  setIsPsaSlab(!isPsaSlab);
                }}
                className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  isPsaSlab
                    ? "border-red-500 bg-red-600/20 text-red-200 shadow-glow"
                    : "border-white/10 bg-black/40 text-gray-300 hover:text-white"
                }`}
              >
                <span>🛡️</span>
                <span>{isPsaSlab ? "GAL Slab Active" : "Simulated GAL Slab"}</span>
              </button>

              {/* 3D Flip Toggle */}
              <button
                type="button"
                onClick={() => {
                  playCardFlipSound();
                  setIsFlipped(!isFlipped);
                }}
                className="flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1.5 text-xs font-semibold text-gold transition hover:bg-gold/20"
              >
                <span>🔄</span>
                <span>{isFlipped ? "Show Front" : "Flip 3D Back"}</span>
              </button>

              {/* Sound Effect Toggle */}
              <button
                type="button"
                onClick={toggleSound}
                className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 text-xs font-semibold text-gray-300 transition hover:text-white"
                title={soundOn ? "Mute audio" : "Enable audio"}
              >
                <span>{soundOn ? "🔊" : "🔇"}</span>
              </button>
            </>
          )}

          {avatarUrl && (
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3.5 py-1.5 text-xs font-semibold text-gray-300 transition hover:border-white/30 hover:text-white"
            >
              <span>🔍</span>
              <span>Inspect</span>
            </button>
          )}
        </div>
      )}

      {/* Foil Finish Customizer Bar */}
      {showActions && viewMode === "card" && (
        <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-black/40 px-3 py-1.5 backdrop-blur-md">
          <span className="text-[11px] font-bold text-gray-400 mr-1">Foil Finish:</span>
          {(["prismatic", "cosmic", "diamond", "matte"] as FoilFinish[]).map((finish) => (
            <button
              key={finish}
              type="button"
              onClick={() => handleFoilSelect(finish)}
              className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                selectedFoil === finish
                  ? "bg-gold text-black shadow-md"
                  : "bg-white/5 text-gray-300 hover:bg-white/15"
              }`}
            >
              {finish}
            </button>
          ))}
        </div>
      )}

      {/* Main Display Frame */}
      {viewMode === "card" ? (
        <TcgCard3D
          avatarUrl={avatarUrl}
          characterName={characterName}
          variationName={variationName}
          tier={tier}
          collectibleId={collectibleId}
          foilFinish={selectedFoil}
          isPsaSlab={isPsaSlab}
          isFlipped={isFlipped}
          onFlipToggle={() => setIsFlipped(!isFlipped)}
        />
      ) : (
        <div className="relative aspect-square w-full max-w-[21rem] overflow-hidden rounded-2xl border border-gold/60 bg-ink shadow-glow">
          <AvatarImage
            src={avatarUrl}
            alt={characterName}
            sizes="(max-width: 640px) 90vw, 320px"
            className="object-cover"
          />
          <div className="absolute bottom-2 right-2 rounded-md bg-black/75 px-2 py-1 backdrop-blur border border-white/10 text-[10px] font-bold text-white uppercase">
            Raw Avatar
          </div>
        </div>
      )}

      {/* Complete Export Suite */}
      {showActions && avatarUrl && (
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleDownloadCard(isFlipped ? "back" : "front")}
            disabled={downloadingCard}
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md transition hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            <span>🎴</span>
            <span>{downloadingCard ? "Exporting High-Res PNG…" : isPsaSlab ? "Download GAL Slab PNG" : "Download TCG Card PNG"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAvatar}
            disabled={downloadingAvatar}
            className="flex items-center gap-2 rounded-lg border border-edge bg-panelMuted px-3.5 py-2 text-xs font-semibold text-gray-200 transition hover:border-white/30 hover:text-white active:scale-95 disabled:opacity-50"
          >
            <span>🖼️</span>
            <span>{downloadingAvatar ? "Fetching Avatar…" : "Download Raw Avatar"}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyClipboard}
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/40 px-3.5 py-2 text-xs font-semibold text-gray-300 transition hover:border-gold/40 hover:text-gold active:scale-95"
          >
            <span>📋</span>
            <span>{copied ? "Copied!" : "Copy Image"}</span>
          </button>
        </div>
      )}

      {/* Fullscreen Inspector Modal */}
      {isFullscreen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md animate-fadeIn"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="relative flex flex-col items-center gap-5 rounded-2xl border border-gold/40 bg-panel p-6 shadow-2xl max-w-lg w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="absolute right-4 top-4 rounded-full bg-black/60 p-2 text-gray-400 hover:text-white"
            >
              ✕
            </button>

            <h3 className="text-lg font-bold text-white">Full-Screen Card Inspection</h3>

            <TcgCard3D
              avatarUrl={avatarUrl}
              characterName={characterName}
              variationName={variationName}
              tier={tier}
              collectibleId={collectibleId}
              foilFinish={selectedFoil}
              isPsaSlab={isPsaSlab}
              isFlipped={isFlipped}
              onFlipToggle={() => setIsFlipped(!isFlipped)}
            />

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  playFoilShimmerSound();
                  setIsPsaSlab(!isPsaSlab);
                }}
                className="rounded-lg bg-red-600/30 px-3.5 py-2 text-xs font-bold text-red-200 border border-red-500/50"
              >
                🛡️ {isPsaSlab ? "Exit GAL Slab" : "Toggle GAL Slab"}
              </button>
              <button
                type="button"
                onClick={() => {
                  playCardFlipSound();
                  setIsFlipped(!isFlipped);
                }}
                className="rounded-lg bg-gold/20 px-3.5 py-2 text-xs font-bold text-gold border border-gold/40"
              >
                🔄 Flip Card
              </button>
              <button
                type="button"
                onClick={() => handleDownloadCard(isFlipped ? "back" : "front")}
                className="rounded-lg bg-neon px-4 py-2 text-xs font-bold text-white shadow-glow"
              >
                🎴 Download High-Res PNG
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
