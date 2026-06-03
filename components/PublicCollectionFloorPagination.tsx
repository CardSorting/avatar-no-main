'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PublicCollectionFloorPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  ariaLabel?: string;
}

export const PublicCollectionFloorPagination: React.FC<PublicCollectionFloorPaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  ariaLabel = 'Collection items',
}) => {
  if (totalPages <= 1) return null;

  const prev = () => onPageChange(Math.max(1, currentPage - 1));
  const next = () => onPageChange(Math.min(totalPages, currentPage + 1));

  return (
    <nav className="collection-pagination" aria-label={ariaLabel}>
      <button
        type="button"
        onClick={prev}
        disabled={currentPage === 1}
        className="collection-pagination__btn"
        aria-label="Previous page"
      >
        <ChevronLeft className="collection-icon collection-icon--lg" />
      </button>
      <span className="collection-pagination__status" aria-live="polite">
        <strong>{currentPage}</strong> / {totalPages}
      </span>
      <button
        type="button"
        onClick={next}
        disabled={currentPage === totalPages}
        className="collection-pagination__btn"
        aria-label="Next page"
      >
        <ChevronRight className="collection-icon collection-icon--lg" />
      </button>
    </nav>
  );
};
