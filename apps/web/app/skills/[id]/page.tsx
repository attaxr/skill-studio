import { notFound } from 'next/navigation';
import { SkillEditorPage } from '@/components/skill-library/skill-editor-page';
import { getCachedLibrary, getCachedSkill } from '@/lib/server/library';

const PLACEHOLDER_ID = '_';

// Every skill known at build time is prerendered, so opening one paints from the static shell.
export async function generateStaticParams() {
  const skills = await getCachedLibrary();
  // Cache Components needs at least one param; the placeholder renders a 404.
  return skills?.length ? skills.map((skill) => ({ id: skill.id })) : [{ id: PLACEHOLDER_ID }];
}

// The whole page depends on which skill is in the URL, and this app does not use Suspense boundaries,
// so client navigations here may wait for the server. Skills created after the build render on demand.
export const instant = false;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === PLACEHOLDER_ID) notFound();
  const skill = await getCachedSkill(id);
  if (skill === null) notFound();
  return <SkillEditorPage skillId={id} initialSkill={skill} />;
}
