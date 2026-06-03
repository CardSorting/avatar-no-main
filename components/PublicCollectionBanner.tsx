'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ManagedImage } from './ManagedImage';
import { osContainer } from '../src/ui/openseaFloorTheme';
import type { PublicCollectionMember } from '../src/ui/publicCollections';

interface PublicCollectionBannerProps {
  coverImageUrl: string;
  previewMembers?: PublicCollectionMember[];
  backHref?: string;
  backLabel?: string;
}

/** Full-bleed hero; compact overlap zone for small collection avatar below. */
export const PublicCollectionBanner: React.FC<PublicCollectionBannerProps> = ({
  coverImageUrl,
  previewMembers = [],
  backHref = '/discovery',
  backLabel = 'All collections',
}) => {
  const tiles = previewMembers.slice(0, 5);
  const featured = previewMembers.slice(0, 10);
  const backdropSrc = tiles[0]?.imageUrl ?? coverImageUrl;

  return (
    <div className="relative w-full h-[216px] sm:h-[264px] md:h-[298px] overflow-hidden bg-[#14161a]">
      <ManagedImage
        src={backdropSrc}
        alt=""
        className="absolute inset-0 w-full h-full object-cover scale-[1.15] blur-[28px] opacity-60 saturate-[1.1]"
      />

      {tiles.length >= 3 ? (
        <div className="absolute inset-0 flex gap-px opacity-[0.85]">
          {tiles.map((member) => (
            <div key={member.id} className="flex-1 min-w-0 h-full overflow-hidden">
              <ManagedImage src={member.imageUrl} alt="" className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      ) : (
        <ManagedImage
          src={coverImageUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-b from-[#04111d]/40 via-[#04111d]/50 to-[#04111d]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_0%,#04111d_94%)]" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, #04111d 0%, transparent 10%, transparent 90%, #04111d 100%)',
        }}
        aria-hidden
      />

      <div className={`absolute top-0 left-0 right-0 z-10 ${osContainer} pt-3 sm:pt-4`}>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-white/90 hover:text-white px-2.5 py-1.5 rounded-[8px] bg-[#04111d]/55 border border-[#263947]/50 backdrop-blur-md transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {backLabel}
        </Link>
      </div>

      {featured.length >= 4 && (
        <div
          className={`absolute bottom-0 left-0 right-0 z-10 ${osContainer} pb-4 hidden md:block`}
          aria-hidden
        >
          <div className="flex gap-1.5 justify-end opacity-75">
            {featured.map((member) => (
              <div
                key={member.id}
                className="w-11 h-11 rounded-[8px] overflow-hidden border border-[#263947]/70 shadow-md"
              >
                <ManagedImage src={member.imageUrl} alt="" className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
