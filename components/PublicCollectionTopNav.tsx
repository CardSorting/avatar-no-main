'use client';

import React from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import { GalxLogo } from './GalxLogo';

interface PublicCollectionTopNavProps {
  active?: 'discover' | 'home';
}

export const PublicCollectionTopNav: React.FC<PublicCollectionTopNavProps> = ({
  active = 'discover',
}) => {
  return (
    <header className="collection-nav">
      <div className="collection-container collection-nav__inner">
        <Link href="/" className="collection-nav__logo" aria-label="galx.ai home">
          <GalxLogo />
        </Link>

        <nav className="collection-nav__actions" aria-label="Site">
          <Link
            href="/discovery"
            className={
              active === 'discover'
                ? 'collection-nav__link collection-nav__link--active'
                : 'collection-nav__link'
            }
          >
            <Compass className="collection-icon" />
            <span className="collection-nav__link-label">Discover</span>
          </Link>
          <Link href="/onboarding/free/forge" className="collection-nav__cta">
            Create
          </Link>
        </nav>
      </div>
    </header>
  );
};
