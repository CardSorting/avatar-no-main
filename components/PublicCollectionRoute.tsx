'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Compass } from 'lucide-react';
import { resolvePublicCollectionId } from '../src/ui/publicCollections';
import { PublicCollectionDetailPage } from './PublicCollectionDetailPage';
import './PublicCollectionGacha.css';

interface PublicCollectionRouteProps {
  /** When set (legacy `/discovery/collections/:id` SSG), skip URL parsing. */
  collectionId?: string;
}

function PublicCollectionRouteInner({ collectionId: collectionIdProp }: PublicCollectionRouteProps) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const collectionId =
    collectionIdProp?.trim() ||
    resolvePublicCollectionId(searchParams.get('id'), pathname);

  if (!collectionId) {
    return (
      <div className="collection-route-empty">
        <Compass className="collection-route-empty__icon" aria-hidden />
        <h1 className="collection-route-empty__title">Pick a collection</h1>
        <p className="collection-route-empty__text">
          Open a character banner from Discover, or publish your own from Collections in the studio.
        </p>
        <Link href="/discovery" className="collection-route-empty__link">
          Back to Discover
        </Link>
      </div>
    );
  }

  return <PublicCollectionDetailPage collectionId={collectionId} />;
}

export const PublicCollectionRoute: React.FC<PublicCollectionRouteProps> = (props) => (
  <Suspense
    fallback={
      <div className="collection-route-loading" role="status" aria-live="polite">
        <span className="collection-route-loading__text">Loading banner…</span>
      </div>
    }
  >
    <PublicCollectionRouteInner {...props} />
  </Suspense>
);
