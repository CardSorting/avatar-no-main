"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface CollectionLikeButtonProps {
  collectionId: string;
  initialLikes: number;
  initialLiked: boolean;
}

export function CollectionLikeButton({
  collectionId,
  initialLikes,
  initialLiked,
}: CollectionLikeButtonProps) {
  const router = useRouter();
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(initialLiked);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/studio/collections/${collectionId}/like`, { method: "POST" });
      if (!res.ok) return;
      const data = (await res.json()) as { liked: boolean; likesCount: number };
      setLiked(data.liked);
      setLikes(data.likesCount);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
        liked
          ? "border-neon/50 bg-neon/10 text-neonSoft"
          : "border-edge bg-panel text-gray-400 hover:border-neon/30 hover:text-white"
      }`}
      aria-pressed={liked}
    >
      <span aria-hidden>{liked ? "♥" : "♡"}</span>
      <span>{likes.toLocaleString()}</span>
    </button>
  );
}
