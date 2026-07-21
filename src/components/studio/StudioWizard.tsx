"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { AvatarImage } from "@/components/AvatarImage";
import { BondingCurveChart } from "./BondingCurveChart";
import {
  ART_STYLES,
  COMPOSITIONS,
  BACKGROUNDS,
  EXPRESSIONS,
} from "@/lib/studio/presets";
import type { StudioAvatar, StudioCustomization } from "@/lib/studio/types";
import Link from "@/components/Link";
import { broadcastCreditBalance } from "@/lib/client/wallet-events";
import { useWallet } from "@/components/WalletProvider";

type Step = "upload" | "headshot" | "customize" | "publish";

const DEFAULT_CUSTOM: StudioCustomization = {
  artStyleId: "anime_clean",
  compositionId: "headshot",
  backgroundId: "gradient_soft",
  expressionId: "confident",
};

function idempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function PresetGrid({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: Array<{ id: string; label: string; description: string }>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={`rounded-xl border p-3 text-left text-xs transition ${
              selected === opt.id
                ? "border-neon bg-neon/10 text-white"
                : "border-edge bg-panelMuted text-gray-300 hover:border-neon/40"
            }`}
          >
            <span className="block font-medium">{opt.label}</span>
            <span className="mt-0.5 block text-[10px] text-gray-500">{opt.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function StudioWizard({ initialCredits }: { initialCredits: number }) {
  const router = useRouter();
  const accentId = useId();
  const { balance, scope, scopeWallet, seedBalance } = useWallet();
  const [step, setStep] = useState<Step>("upload");
  const [localCredits, setLocalCredits] = useState(initialCredits);
  const credits = scope === "studio_wizard" && balance != null ? balance : localCredits;

  useEffect(() => {
    scopeWallet("studio_wizard");
    seedBalance(initialCredits);
  }, [initialCredits, scopeWallet, seedBalance]);
  const [busy, setBusy] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [headshot, setHeadshot] = useState<StudioAvatar | null>(null);
  const [styled, setStyled] = useState<StudioAvatar | null>(null);
  const [customization, setCustomization] = useState<StudioCustomization>(DEFAULT_CUSTOM);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");

  const studioFetch = useCallback(
    async (url: string, body: Record<string, unknown>, idemPrefix: string) => {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey(idemPrefix),
        },
        body: JSON.stringify(body),
      });
      return (await res.json()) as Record<string, unknown> & { error?: string };
    },
    [],
  );

  const onFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Image must be under 8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setUploadPreview(reader.result as string);
      setError(null);
    };
    reader.readAsDataURL(file);
  }, []);

  async function generateHeadshot() {
    if (!uploadPreview) return;
    setBusy(true);
    setError(null);
    try {
      const data = await studioFetch(
        "/api/studio/avatars/headshot",
        { referenceImage: uploadPreview },
        "headshot",
      );
      if (data.error) {
        setError(data.error === "insufficient_credits" ? "Not enough credits (10 required)." : "Headshot generation failed.");
        return;
      }
      if (data.avatar) setHeadshot(data.avatar as StudioAvatar);
      if (typeof data.creditsRemaining === "number") {
        setLocalCredits(data.creditsRemaining);
        broadcastCreditBalance(data.creditsRemaining);
      }
      setStep("headshot");
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function applyCustomization() {
    if (!headshot) return;
    setBusy(true);
    setError(null);
    try {
      const data = await studioFetch(
        "/api/studio/avatars/customize",
        { headshotId: headshot.id, customization },
        "customize",
      );
      if (data.error) {
        setError(data.error === "insufficient_credits" ? "Not enough credits (2 required)." : "Customization failed.");
        return;
      }
      if (data.avatar) setStyled(data.avatar as StudioAvatar);
      if (typeof data.creditsRemaining === "number") {
        setLocalCredits(data.creditsRemaining);
        broadcastCreditBalance(data.creditsRemaining);
      }
      setStep("publish");
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function publishCollection() {
    if (!styled || !title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/studio/collections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey("publish"),
        },
        body: JSON.stringify({
          avatarId: styled.id,
          title: title.trim(),
          subtitle: subtitle.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; collection?: { id: string }; creditsRemaining?: number };
      if (!res.ok) {
        setError(
          data.error === "insufficient_credits"
            ? "Not enough credits for launch fee."
            : "Failed to publish collection.",
        );
        return;
      }
      if (typeof data.creditsRemaining === "number") {
        setLocalCredits(data.creditsRemaining);
        broadcastCreditBalance(data.creditsRemaining);
      }
      if (data.collection?.id) {
        setNavigating(true);
        router.push(`/studio/collections/${data.collection.id}`);
      }
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  const steps: Array<{ id: Step; label: string }> = [
    { id: "upload", label: "Upload" },
    { id: "headshot", label: "Headshot" },
    { id: "customize", label: "Style" },
    { id: "publish", label: "Launch" },
  ];
  const stepIndex = steps.findIndex((s) => s.id === step);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <div
            key={s.id}
            className={`flex items-center gap-2 rounded-full px-3 py-1 text-xs ${
              i <= stepIndex ? "bg-neon/20 text-neonSoft" : "bg-panelMuted text-gray-500"
            }`}
          >
            <span className="font-medium">{i + 1}</span>
            {s.label}
          </div>
        ))}
        <span className="ml-auto text-xs text-gray-500">{credits} credits</span>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300" role="alert">
          <span>{error}</span>
          {error.includes("credits") && (
            <Link href="/forge/credits?returnTo=%2Fstudio%2Fcreate" className="font-medium text-neonSoft hover:text-white">
              Refill →
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-6">
          {step === "upload" && (
            <>
              <h2 className="text-lg font-semibold">Upload your photo</h2>
              <p className="text-sm text-gray-400">
                We&apos;ll transform it into a headshot-style PFP while preserving your likeness.
              </p>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-edge bg-panelMuted px-6 py-12 transition hover:border-neon/50">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onFile(f);
                  }}
                />
                <span className="text-4xl">📷</span>
                <span className="mt-2 text-sm text-gray-300">Drop a photo or click to browse</span>
              </label>
              {uploadPreview && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={generateHeadshot}
                  className="w-full rounded-xl bg-neon px-4 py-3 text-sm font-semibold text-white hover:bg-neonSoft disabled:opacity-50"
                >
                  {busy ? "Generating headshot…" : "Generate headshot (10 credits)"}
                </button>
              )}
            </>
          )}

          {step === "headshot" && headshot && (
            <>
              <h2 className="text-lg font-semibold">Review your headshot</h2>
              <p className="text-sm text-gray-400">
                Happy with the base? Continue to styling, or re-upload to try again.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHeadshot(null);
                    setStep("upload");
                  }}
                  className="rounded-xl border border-edge px-4 py-2 text-sm text-gray-300 hover:border-neon/40"
                >
                  Re-upload
                </button>
                <button
                  type="button"
                  onClick={() => setStep("customize")}
                  className="flex-1 rounded-xl bg-neon px-4 py-2 text-sm font-semibold text-white hover:bg-neonSoft"
                >
                  Continue to style →
                </button>
              </div>
            </>
          )}

          {step === "customize" && (
            <>
              <h2 className="text-lg font-semibold">Customize your avatar</h2>
              <PresetGrid label="Art style" options={ART_STYLES} selected={customization.artStyleId} onSelect={(id) => setCustomization((c) => ({ ...c, artStyleId: id }))} />
              <PresetGrid label="Composition" options={COMPOSITIONS} selected={customization.compositionId} onSelect={(id) => setCustomization((c) => ({ ...c, compositionId: id }))} />
              <PresetGrid label="Background" options={BACKGROUNDS} selected={customization.backgroundId} onSelect={(id) => setCustomization((c) => ({ ...c, backgroundId: id }))} />
              <PresetGrid label="Expression" options={EXPRESSIONS} selected={customization.expressionId} onSelect={(id) => setCustomization((c) => ({ ...c, expressionId: id }))} />
              <label className="block">
                <span className="text-sm text-gray-400">Accent color (optional)</span>
                <input
                  id={accentId}
                  type="color"
                  value={customization.accentColor ?? "#7c5cff"}
                  onChange={(e) => setCustomization((c) => ({ ...c, accentColor: e.target.value }))}
                  className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-edge bg-panelMuted"
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={applyCustomization}
                className="w-full rounded-xl bg-neon px-4 py-3 text-sm font-semibold text-white hover:bg-neonSoft disabled:opacity-50"
              >
                {busy ? "Applying style…" : "Apply customization (2 credits)"}
              </button>
            </>
          )}

          {step === "publish" && (
            <>
              <h2 className="text-lg font-semibold">Launch your collection</h2>
              <p className="text-sm text-gray-400">
                PUMP-style bonding curve. Launch fee: 5 credits. You earn 70% royalties on every mint.
              </p>
              <label className="block">
                <span className="text-sm text-gray-400">Collection title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My PFP Collection"
                  className="mt-1 w-full rounded-xl border border-edge bg-panelMuted px-4 py-2 text-sm outline-none focus:border-neon"
                />
              </label>
              <label className="block">
                <span className="text-sm text-gray-400">Subtitle</span>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Creator token · headshot series"
                  className="mt-1 w-full rounded-xl border border-edge bg-panelMuted px-4 py-2 text-sm outline-none focus:border-neon"
                />
              </label>
              <button
                type="button"
                disabled={busy || navigating || !title.trim()}
                onClick={publishCollection}
                className="w-full rounded-xl bg-neon px-4 py-3 text-sm font-semibold text-white hover:bg-neonSoft disabled:opacity-50"
              >
                {busy ? "Publishing…" : navigating ? "Opening collection…" : "Publish collection (5 credits)"}
              </button>
            </>
          )}
        </div>

        <div className="relative aspect-square overflow-hidden rounded-2xl border border-edge bg-panelMuted">
          <AvatarImage
            src={styled?.imageUrl ?? headshot?.imageUrl ?? uploadPreview}
            alt="Preview"
            sizes="(max-width:1024px) 100vw, 50vw"
            emptyLabel="Upload a photo to preview"
          />
        </div>
      </div>
    </div>
  );
}
