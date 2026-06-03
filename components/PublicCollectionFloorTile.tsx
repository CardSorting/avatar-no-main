'use client';

import React from 'react';
import { ManagedImage } from './ManagedImage';
import type { PublicCollectionMember } from '../src/ui/publicCollections';

interface PublicCollectionFloorTileProps {
  member: PublicCollectionMember;
  index: number;
  displayName: string;
  compact?: boolean;
  onSelect: (member: PublicCollectionMember) => void;
}

export const PublicCollectionFloorTile: React.FC<PublicCollectionFloorTileProps> = ({
  member,
  index,
  displayName,
  onSelect,
}) => {
  const tokenId = member.role === 'base' ? '#0' : `#${index + 1}`;

  return (
    <button type="button" onClick={() => onSelect(member)} className="collection-tile">
      <div className="collection-tile__media">
        <ManagedImage src={member.imageUrl} alt={displayName} className="collection-tile__img" />
        {member.role === 'base' && <span className="collection-tile__badge">Base</span>}
      </div>
      <div className="collection-tile__caption">
        <p className="collection-tile__name">{displayName}</p>
        <p className="collection-tile__id">{tokenId}</p>
      </div>
    </button>
  );
};
