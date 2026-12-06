import { readSkillGuideFile } from '@/lib/server/skill-guide';

export async function GET() {
  return new Response(await readSkillGuideFile('scripts/check_skill.py'), {
    headers: { 'content-type': 'text/x-python; charset=utf-8', 'content-disposition': 'inline; filename="check_skill.py"' },
  });
}
