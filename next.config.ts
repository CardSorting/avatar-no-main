/**
 * [LAYER: INFRASTRUCTURE]
 */
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  // Legacy `/discovery/collections/:id` URLs are handled by:
  // - SSG pages for demo seeds (`app/discovery/collections/[id]`)
  // - Firebase Hosting rewrites in firebase.json (arbitrary ids → `/discovery/collection`)
  // Do not add `rewrites` here — they are incompatible with `output: 'export'`.
};

export default nextConfig;
