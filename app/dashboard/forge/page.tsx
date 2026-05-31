import { AvatarApp } from '../../../components/AvatarApp';
import { GenerationRealtime } from '../../../components/realtime/GenerationRealtime';

export default function ForgePage() {
  return (
    <>
      {/* Tiny realtime client component; the page itself stays a Server Component. */}
      <GenerationRealtime />
      <AvatarApp
        initialRoute="dashboard"
        initialDashboardTab="forge"
      />
    </>
  );
}
