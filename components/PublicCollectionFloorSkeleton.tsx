'use client';

import React from 'react';

interface PublicCollectionFloorSkeletonProps {
  count?: number;
  compact?: boolean;
}

export const PublicCollectionFloorSkeleton: React.FC<PublicCollectionFloorSkeletonProps> = ({
  count = 12,
  compact = false,
}) => {
  return (
    <div
      className={compact ? 'collection-grid collection-grid--compact' : 'collection-grid'}
      aria-hidden
    >
      {Array.from({ length: count }).map((_, index) => (
        <div key={index}>
          <div className="collection-tile__media collection-skeleton-block" />
        </div>
      ))}
    </div>
  );
};
