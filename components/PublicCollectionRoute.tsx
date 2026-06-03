'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Compass } from 'lucide-react';
import { resolvePublicCollectionId } from '../src/ui/publicCollections';
import { PublicCollectionDetailPage } from './PublicCollectionDetailPage';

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
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-6 text-center">
        <Compass className="h-10 w-10 text-[#00e59b] mb-4" />
        <h1 className="text-xl font-bold text-white">Choose a collection</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-md">
          Open a public collection from Discover, or publish one from Collections.
        </p>
        <Link
          href="/discovery"
          className="mt-6 text-sm font-semibold text-[#00e59b] hover:underline"
        >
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
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <span className="text-xs font-mono text-slate-500 uppercase tracking-widest animate-pulse">
          Loading collection…
        </span>
      </div>
    }
  >
    <PublicCollectionRouteInner {...props} />
  </Suspense>
);
