'use client';

import { useRouter } from 'next/navigation';
import { SkillWorkspace } from '@/components/skill-studio/skill-workspace';
import type { SkillData } from '@/lib/hooks/use-skills';

export function SkillEditorPage({ skillId, initialSkill }: { skillId: string; initialSkill?: SkillData }) {
  const router = useRouter();
  return <SkillWorkspace skillId={skillId} initialSkill={initialSkill} onDeleted={() => router.push('/')} />;
}
