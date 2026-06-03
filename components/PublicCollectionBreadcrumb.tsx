'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

interface PublicCollectionBreadcrumbProps {
  collectionTitle: string;
}

/** Familiar trail: Discover → current banner (matches app store / game hub patterns). */
export const PublicCollectionBreadcrumb: React.FC<PublicCollectionBreadcrumbProps> = ({
  collectionTitle,
}) => {
  return (
    <nav className="collection-crumb" aria-label="You are here">
      <ol className="collection-crumb__list">
        <li className="collection-crumb__item">
          <Link href="/discovery" className="collection-crumb__link">
            Discover
          </Link>
        </li>
        <li className="collection-crumb__sep" aria-hidden>
          <ChevronRight className="collection-icon collection-icon--sm" />
        </li>
        <li className="collection-crumb__item">
          <span className="collection-crumb__current" aria-current="page">
            {collectionTitle}
          </span>
        </li>
      </ol>
    </nav>
  );
};
