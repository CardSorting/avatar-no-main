import React from 'react';
import { Button } from './Button';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  ariaLabel?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  ariaLabel = 'Pages',
}) => {
  if (totalPages <= 1) return null;

  const goToFirst = () => onPageChange(1);
  const goToPrevious = () => onPageChange(Math.max(1, currentPage - 1));
  const goToNext = () => onPageChange(Math.min(totalPages, currentPage + 1));
  const goToLast = () => onPageChange(totalPages);

  return (
    <nav
      className="flex flex-wrap items-center justify-center gap-2 py-6 mt-4 border-t border-slate-800/50"
      aria-label={ariaLabel}
    >
      <Button 
        variant="secondary" 
        disabled={currentPage === 1}
        onClick={goToFirst}
        className="text-xs px-3 py-1.5"
      >
        First
      </Button>

      <Button
        variant="secondary"
        disabled={currentPage === 1}
        onClick={goToPrevious}
        className="text-xs px-3 py-1.5"
      >
        Previous
      </Button>
      
      <span className="min-w-[120px] text-center text-sm text-slate-400 font-mono" aria-live="polite">
        Page <span className="text-white font-bold">{currentPage}</span> of {totalPages}
      </span>

      <Button 
        variant="secondary" 
        disabled={currentPage === totalPages}
        onClick={goToNext}
        className="text-xs px-3 py-1.5"
      >
        Next
      </Button>

      <Button
        variant="secondary"
        disabled={currentPage === totalPages}
        onClick={goToLast}
        className="text-xs px-3 py-1.5"
      >
        Last
      </Button>
    </nav>
  );
};
