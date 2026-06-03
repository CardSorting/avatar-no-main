/**
 * Public collection detail — `/discovery/collection?id=…`
 * Also resolves ids from `/discovery/collections/:id` when Firebase Hosting
 * rewrites that path here (production static export).
 */
import { PublicCollectionRoute } from '../../../components/PublicCollectionRoute';

export default function PublicCollectionPage() {
  return <PublicCollectionRoute />;
}
