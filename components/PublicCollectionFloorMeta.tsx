'use client';

import React from 'react';

interface PublicCollectionFloorMetaProps {
  showing: number;
  total: number;
  page?: number;
  totalPages?: number;
}

export const PublicCollectionFloorMeta: React.FC<PublicCollectionFloorMetaProps> = ({
  showing,
  total,
  page,
  totalPages,
}) => {
  return (
    <p className="collection-gallery__meta">
      <span>
        <strong>{showing}</strong>
        {total !== showing ? (
          <>
            {' '}
            of <strong>{total}</strong>
          </>
        ) : null}{' '}
        {total === 1 ? 'character' : 'characters'}
      </span>
      {page != null && totalPages != null && totalPages > 1 && (
        <>
          <span className="collection-gallery__meta-sep" aria-hidden>
            ·
          </span>
          <span>
            Page {page} of {totalPages}
          </span>
        </>
      )}
    </p>
  );
};
