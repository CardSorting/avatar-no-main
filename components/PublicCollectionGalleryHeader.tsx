'use client';

import React from 'react';
import { Grid3x3 } from 'lucide-react';

interface PublicCollectionGalleryHeaderProps {
  total: number;
  showing: number;
}

export const PublicCollectionGalleryHeader: React.FC<PublicCollectionGalleryHeaderProps> = ({
  total,
  showing,
}) => {
  return (
    <header className="collection-gallery-head">
      <div className="collection-gallery-head__row">
        <Grid3x3 className="collection-icon" aria-hidden />
        <div>
          <h2 className="collection-gallery-head__title">All characters</h2>
          <p className="collection-gallery-head__hint">
            Tap a portrait to open its trading card — drag to tilt, tap to flip.
          </p>
        </div>
      </div>
      <p className="collection-gallery-head__count" aria-live="polite">
        Showing <strong>{showing}</strong> of <strong>{total}</strong>
      </p>
    </header>
  );
};
