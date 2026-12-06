import { readSkillGuideFile } from '@/lib/server/skill-guide';

// The authoring skill agents follow when they update or edit skills from Skill Studio.
export async function GET() {
  return new Response(await readSkillGuideFile('SKILL.md'), { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}
