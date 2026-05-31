import { notFound } from 'next/navigation';
import { AvatarApp, DashboardTab } from '../../page';

interface DashboardTabPageProps {
  params: Promise<{
    tab: string;
  }>;
}

const DASHBOARD_TABS: DashboardTab[] = [
  'feed',
  'forge',
  'library',
  'sequencer',
  'billing',
];

export default async function DashboardTabPage({ params }: DashboardTabPageProps) {
  const { tab } = await params;

  if (!DASHBOARD_TABS.includes(tab as DashboardTab)) {
    notFound();
  }

  return (
    <AvatarApp
      initialRoute="dashboard"
      initialDashboardTab={tab as DashboardTab}
    />
  );
}
