'use client';

import React, { useMemo } from 'react';
import { ManagedImage } from './ManagedImage';
import type { PublicCollectionMember } from '../src/ui/publicCollections';
import { getMemberGachaSnapshot } from '../src/ui/publicCollectionCollectibles';

interface PublicCollectionFloorTileProps {
  member: PublicCollectionMember;
  index: number;
  displayName: string;
  memberCount: number;
  variantCount: number;
  allMembers: PublicCollectionMember[];
  onSelect: (member: PublicCollectionMember) => void;
}

export const PublicCollectionFloorTile: React.FC<PublicCollectionFloorTileProps> = ({
  member,
  index,
  displayName,
  memberCount,
  variantCount,
  allMembers,
  onSelect,
}) => {
  const tokenId = member.role === 'base' ? '#0' : `#${index + 1}`;
  const gacha = useMemo(
    () => getMemberGachaSnapshot(member, index, memberCount, variantCount, allMembers),
    [allMembers, index, member, memberCount, variantCount]
  );

  return (
    <button
      type="button"
      onClick={() => onSelect(member)}
      className={`collection-tile collection-tile--${gacha.tier}`}
      aria-label={`${displayName}, ${gacha.tierPlainName}, ${gacha.tierCode}`}
    >
      <div className="collection-tile__media">
        <ManagedImage src={member.imageUrl} alt="" className="collection-tile__img" />
        <span className={`collection-tile__rarity collection-tile__rarity--${gacha.tier}`}>
          {gacha.tierCode}
        </span>
        {member.role === 'base' ? (
          <span className="collection-tile__role">Main</span>
        ) : null}
      </div>
      <div className="collection-tile__caption">
        <p className="collection-tile__name">{displayName}</p>
        <p className="collection-tile__id">
          {tokenId} · {gacha.tierPlainName}
        </p>
      </div>
    </button>
  );
};
