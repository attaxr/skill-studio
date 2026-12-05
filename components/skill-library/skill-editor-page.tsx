'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { SkillWorkspace } from '@/components/skill-studio/skill-workspace';

export function SkillEditorPage({ skillId }: { skillId: string }) {
  const router = useRouter();

  return (
    <div className="flex min-h-dvh flex-col">
      <nav aria-label="Breadcrumb" className="border-b border-border px-4 py-2 md:px-6">
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          All skills
        </Link>
      </nav>
      <SkillWorkspace skillId={skillId} onDeleted={() => router.push('/')} />
    </div>
  );
}
