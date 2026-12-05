import { SkillEditorPage } from '@/components/skill-library/skill-editor-page';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SkillEditorPage skillId={id} />;
}
