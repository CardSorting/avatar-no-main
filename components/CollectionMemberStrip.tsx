'use client';

import React from 'react';
import { Avatar } from '@/src/domain/models/Avatar';
import { ManagedImage } from './ManagedImage';

interface CollectionMemberStripProps {
  members: Avatar[];
  rootId: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export const CollectionMemberStrip: React.FC<CollectionMemberStripProps> = ({
  members,
  rootId,
  selectedId,
  onSelect,
}) => {
  if (members.length <= 1) return null;

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-2">
      <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500 px-1 mb-2">
        Quick jump · {members.length} in tree
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
        {members.map((avatar) => {
          const isBase = avatar.id === rootId;
          const isSelected = selectedId === avatar.id;

          return (
            <button
              key={avatar.id}
              type="button"
              onClick={() => onSelect(avatar.id)}
              className={`relative shrink-0 w-14 h-14 rounded-lg overflow-hidden border transition
                ${isSelected ? 'border-[#00e59b] ring-2 ring-[#00e59b]/30' : 'border-slate-700 hover:border-slate-500'}`}
              title={avatar.prompt}
            >
              <ManagedImage
                src={avatar.imageData}
                alt={avatar.prompt}
                className="w-full h-full object-cover"
              />
              {isBase && (
                <span className="absolute top-0.5 left-0.5 text-[7px] font-mono font-bold uppercase bg-slate-950/90 text-[#00e59b] px-1 rounded">
                  Base
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
