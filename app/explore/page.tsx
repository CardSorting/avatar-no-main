/**
 * [LAYER: INFRASTRUCTURE]
 */
import { AvatarApp } from '../../components/AvatarApp';

export default function ExplorePage() {
  return (
    <AvatarApp
      initialRoute="dashboard"
      initialDashboardTab="overview"
    />
  );
}