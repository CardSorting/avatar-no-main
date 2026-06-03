/**
 * Legacy public collection URLs — `/discovery/collections/:id`
 * Pre-rendered for demo seeds; other ids are served via Firebase Hosting rewrite
 * to `/discovery/collection` (client resolves id from the path).
 */
import type { Metadata } from 'next';
import { PublicCollectionRoute } from '../../../../components/PublicCollectionRoute';
import {
  PUBLIC_COLLECTION_SEED_ROOT_IDS,
  getPublicCollectionLegacyPath,
} from '../../../../src/ui/publicCollections';

type PageProps = {
  params: Promise<{ id: string }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return PUBLIC_COLLECTION_SEED_ROOT_IDS.map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const title = 'Variant collection — galx.ai Discover';
  const description = `Public avatar collection: base portrait plus linked style variants from galx.ai Collections.`;

  return {
    title,
    description,
    alternates: { canonical: getPublicCollectionLegacyPath(decodedId) },
    openGraph: {
      title,
      description,
      url: getPublicCollectionLegacyPath(decodedId),
      type: 'website',
    },
    robots: { index: true, follow: true },
  };
}

export default async function LegacyPublicCollectionPage({ params }: PageProps) {
  const { id } = await params;
  return <PublicCollectionRoute collectionId={decodeURIComponent(id)} />;
}
