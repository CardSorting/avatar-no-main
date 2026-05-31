/**
 * [LAYER: INFRASTRUCTURE]
 */
import { AvatarApp } from '../../components/AvatarApp';

export default function GalleryPage() {
  return (
    <AvatarApp
      initialRoute="dashboard"
      initialDashboardTab="library"
    />
  );
}