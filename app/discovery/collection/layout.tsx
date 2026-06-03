/**
 * Metadata for static `/discovery/collection?id=…` (client page).
 */
import '../../../components/PublicCollection.css';
import type { Metadata } from 'next';

const TITLE = 'Public Avatar Collection — galx.ai Discover';
const DESCRIPTION =
  'Browse a public variant collection: base avatar plus linked style edits published from galx.ai Collections.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/discovery/collection' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/discovery/collection',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function PublicCollectionLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
