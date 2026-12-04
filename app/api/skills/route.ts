import { readJsonObject } from '@/lib/skills/http';
import { getSkillRepository, repositoryErrorResponse } from '@/lib/skills/repository';

export const dynamic = 'force-dynamic';

const MAX_NAME_LENGTH = 100;

export async function GET() {
  try {
    return Response.json(await getSkillRepository().list());
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body) {
    return Response.json({ error: 'Send a JSON object.' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, MAX_NAME_LENGTH) : '';
  if (!name) {
    return Response.json({ error: 'Give the skill a name.' }, { status: 400 });
  }

  try {
    const created = await getSkillRepository().create({ name });
    return Response.json(created, { status: 201 });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}
