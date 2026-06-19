"use client";

/**
 * Screen-reader announcements for async generation status (WCAG live region pattern).
 */
export function GenerationLiveRegion({ message }: { message: string }) {
  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true">
      {message}
    </p>
  );
}
