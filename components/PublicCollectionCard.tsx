'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Star } from 'lucide-react';
import { ManagedImage } from './ManagedImage';
import type { PublicCollection } from '../src/ui/publicCollections';
import { getPublicCollectionPath } from '../src/ui/publicCollections';

interface PublicCollectionCardProps {
  collection: PublicCollection;
  onToggleLike?: (id: string) => void;
}

/** OpenSea browse card: mosaic strip, overlapping logo, stats row. */
export const PublicCollectionCard: React.FC<PublicCollectionCardProps> = ({
  collection,
  onToggleLike,
}) => {
  const tiles = useMemo(() => collection.members.slice(0, 5), [collection.members]);
  const href = getPublicCollectionPath(collection.id);

  return (
    <article className="os-floor-card group relative rounded-[16px] border border-[#263947] bg-[#0d1b2a] overflow-hidden transition-[border-color,box-shadow,transform] duration-200 hover:border-[#353840] hover:shadow-[0_16px_48px_rgba(0,0,0,0.45)] hover:-translate-y-1">
      <Link href={href} className="block">
        <div className="relative h-[100px] sm:h-[116px] overflow-hidden bg-[#14161a]">
          {tiles.length > 0 ? (
            <div className="absolute inset-0 flex gap-px">
              {tiles.map((member) => (
                <div key={member.id} className="flex-1 min-w-0 h-full overflow-hidden">
                  <ManagedImage
                    src={member.imageUrl}
                    alt=""
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                  />
                </div>
              ))}
            </div>
          ) : (
            <ManagedImage
              src={collection.coverImageUrl}
              alt=""
              className="w-full h-full object-cover blur-lg scale-110 opacity-75"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1b2a] via-transparent to-transparent" />
          <span className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#04111d]/70 border border-[#263947]/80 text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm">
            <ArrowUpRight className="h-4 w-4" aria-hidden />
          </span>
        </div>

        <div className="relative px-4 pb-4 pt-0 -mt-8 sm:-mt-9">
          <div className="flex gap-3.5 items-start">
            <div className="shrink-0 w-[52px] h-[52px] sm:w-[60px] sm:h-[60px] rounded-[12px] overflow-hidden ring-[3px] ring-[#0d1b2a] border border-[#353840] bg-[#14161a] shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
              <ManagedImage
                src={collection.coverImageUrl}
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0 pt-5 sm:pt-6 pr-1">
              <h3 className="text-base font-semibold text-white truncate group-hover:text-[#2081e2] transition-colors tracking-[-0.02em]">
                {collection.title}
              </h3>
              <p className="text-[13px] text-[#8a939b] truncate mt-1">
                By <span className="text-[#2081e2] font-medium">{collection.creatorName}</span>
              </p>
              <dl className="flex items-center gap-5 mt-2.5">
                <div className="text-[12px] text-[#8a939b]">
                  <dt className="sr-only">Items</dt>
                  <dd>
                    <span className="text-white font-medium tabular-nums text-[15px]">
                      {collection.memberCount}
                    </span>{' '}
                    <span className="text-[#6d7680]">items</span>
                  </dd>
                </div>
                <div className="text-[12px] text-[#8a939b]">
                  <dt className="sr-only">Favorited</dt>
                  <dd>
                    <span className="text-white font-medium tabular-nums text-[15px]">
                      {collection.likesCount}
                    </span>{' '}
                    <span className="text-[#6d7680]">favorited</span>
                  </dd>
                </div>
              </dl>
            </div>
            {onToggleLike && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onToggleLike(collection.id);
                }}
                className={`shrink-0 mt-7 os-btn-icon h-9 w-9 z-10 ${
                  collection.hasLiked ? 'border-[#e8608c]/40 text-[#e8608c] bg-[#e8608c]/10' : ''
                }`}
                aria-label="Favorite"
              >
                <Star className={`h-4 w-4 ${collection.hasLiked ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </Link>
    </article>
  );
};
