import { SkillsLibrary } from '@/components/skill-library/skills-library';
import { getCachedLibrary } from '@/lib/server/library';

export const instant = true;

export default async function Page() {
  return <SkillsLibrary initialSkills={await getCachedLibrary()} />;
}
