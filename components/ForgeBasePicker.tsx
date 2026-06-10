'use client';

import React, { useMemo } from 'react';
import { Avatar } from '@/src/domain/models/Avatar';
import { ManagedImage } from './ManagedImage';
import {
  getCollectionContext,
  sortForgeBaseCandidates,
} from '../src/ui/collectionPreviews';

interface ForgeBasePickerProps {
  avatars: Avatar[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled?: boolean;
}

export const ForgeBasePicker: React.FC<ForgeBasePickerProps> = ({
  avatars,
  selectedId,
  onSelect,
  disabled = false,
}) => {
  const candidates = useMemo(() => sortForgeBaseCandidates(avatars), [avatars]);
  const selected = candidates.find((avatar) => avatar.id === selectedId) ?? candidates[0];

  if (candidates.length <= 1) return null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/55 p-3 space-y-2">
      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
        Variant batch base
      </p>
      <div className="flex gap-2 items-center">
        {selected && (
          <ManagedImage
            src={selected.imageData}
            alt={selected.prompt}
            className="w-10 h-10 rounded-lg object-cover border border-slate-700 shrink-0"
          />
        )}
        <select
          value={selected?.id ?? ''}
          disabled={disabled}
          onChange={(event) => onSelect(event.target.value)}
          className="flex-1 h-9 rounded-lg border border-slate-800 bg-slate-950 px-2 text-xs text-slate-200 outline-none focus:border-[#00e59b] focus:ring-2 focus:ring-[#00e59b]/20 disabled:opacity-50"
        >
          {candidates.map((avatar) => {
            const ctx = getCollectionContext(avatar, avatars);
            const suffix =
              ctx.memberCount > 1
                ? ` · ${ctx.memberCount} in tree`
                : '';
            return (
              <option key={avatar.id} value={avatar.id}>
                {avatar.prompt.slice(0, 48)}
                {avatar.prompt.length > 48 ? '…' : ''}
                {suffix}
              </option>
            );
          })}
        </select>
      </div>
      <p className="text-[10px] text-slate-500 leading-relaxed">
        Style variants attach to this saved avatar. Trees with existing variants are listed first.
      </p>
    </div>
  );
};
