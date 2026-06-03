'use client';

import React from 'react';

export type CollectionSection = 'about' | 'characters';

interface PublicCollectionLocalNavProps {
  active: CollectionSection;
}

/** Sticky in-page tabs — same pattern as game “Home / Roster” navigation. */
export const PublicCollectionLocalNav: React.FC<PublicCollectionLocalNavProps> = ({ active }) => {
  return (
    <nav className="collection-local-nav" aria-label="Banner sections">
      <a
        href="#collection-about"
        className={
          active === 'about'
            ? 'collection-local-nav__link collection-local-nav__link--active'
            : 'collection-local-nav__link'
        }
        aria-current={active === 'about' ? 'page' : undefined}
      >
        About
      </a>
      <a
        href="#collection-characters"
        className={
          active === 'characters'
            ? 'collection-local-nav__link collection-local-nav__link--active'
            : 'collection-local-nav__link'
        }
        aria-current={active === 'characters' ? 'page' : undefined}
      >
        Characters
      </a>
    </nav>
  );
};
