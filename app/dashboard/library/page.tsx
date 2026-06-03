/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Legacy `/dashboard/library` route — redirects to `/dashboard/collections`.
 */

import { redirect } from 'next/navigation';

export default function LibraryPage() {
  redirect('/dashboard/collections');
}
