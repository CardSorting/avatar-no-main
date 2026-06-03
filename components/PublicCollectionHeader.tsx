'use client';

import React from 'react';
import { BadgeCheck, Link2, MoreHorizontal, Star } from 'lucide-react';
import { ManagedImage } from './ManagedImage';

interface PublicCollectionHeaderProps {
  title: string;
  coverImageUrl: string;
  creatorName: string;
  creatorAvatar: string;
  hasLiked?: boolean;
  shareLabel: string;
  onFavorite: () => void;
  onShare: () => void;
}

/** OpenSea-style collection identity: compact square avatar + title row + actions. */
export const PublicCollectionHeader: React.FC<PublicCollectionHeaderProps> = ({
  title,
  coverImageUrl,
  creatorName,
  creatorAvatar,
  hasLiked,
  shareLabel,
  onFavorite,
  onShare,
}) => {
  return (
    <header className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-end gap-3.5 sm:gap-4 min-w-0 flex-1">
          <div className="os-collection-avatar shrink-0 w-14 h-14 sm:w-20 sm:h-20 md:w-[86px] md:h-[86px] rounded-[12px] overflow-hidden bg-[#14161a] ring-4 ring-[#04111d] shadow-[0_4px_20px_rgba(0,0,0,0.45)]">
            <ManagedImage src={coverImageUrl} alt={title} className="w-full h-full object-cover" />
          </div>

          <div className="min-w-0 flex-1 pb-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h1 className="text-[22px] sm:text-[28px] md:text-[32px] font-semibold text-white leading-[1.1] tracking-[-0.03em] break-words">
                {title}
              </h1>
              <BadgeCheck className="h-5 w-5 sm:h-5 sm:w-5 text-[#2081e2] shrink-0" aria-hidden />
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 mt-2">
              <div className="inline-flex items-center gap-1.5 min-w-0">
                <ManagedImage
                  src={creatorAvatar}
                  alt=""
                  className="w-5 h-5 rounded-full ring-1 ring-[#353840] shrink-0"
                />
                <span className="text-[13px] sm:text-sm text-[#8a939b] truncate">
                  By <span className="text-[#2081e2] font-medium">{creatorName}</span>
                </span>
              </div>
              <span
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8a939b] px-2 py-0.5 rounded-md border border-[#263947] bg-[#0d1b2a]/80 shrink-0"
                title="Published on galx.ai"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#2081e2]" aria-hidden />
                galx.ai
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:shrink-0 sm:pb-0.5">
          <button
            type="button"
            onClick={onFavorite}
            className={`h-10 w-10 flex items-center justify-center rounded-[12px] border transition-colors shrink-0 ${
              hasLiked
                ? 'border-[#e8608c]/50 bg-[#e8608c]/12 text-[#e8608c]'
                : 'border-[#353840] bg-[#0d1b2a] text-[#8a939b] hover:text-white hover:border-[#8a939b]'
            }`}
            aria-label="Favorite collection"
          >
            <Star className={`h-[17px] w-[17px] ${hasLiked ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onShare}
            className="os-btn-primary h-10 flex-1 sm:flex-none sm:min-w-[100px] px-4 flex items-center justify-center gap-2 text-sm font-semibold"
            aria-label="Share collection"
          >
            <Link2 className="h-4 w-4 shrink-0" />
            {shareLabel}
          </button>
          <button
            type="button"
            className="os-btn-icon h-10 w-10 text-[#8a939b] hover:text-white shrink-0"
            aria-label="More options"
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
};
