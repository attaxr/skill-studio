import type { Metadata } from 'next';
import { SettingsPage } from '@/components/settings/settings-page';

export const metadata: Metadata = {
  title: 'Settings | Skill Studio',
  description: 'Configure AI provider credentials and GitHub access for Skill Studio.',
};

export default function Page() {
  return <SettingsPage />;
}
