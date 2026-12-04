import { readJsonObject } from '@/lib/skills/http';
import { getSkillRepository, repositoryErrorResponse } from '@/lib/skills/repository';

export const dynamic = 'force-dynamic';

const MAX_CONTENT_LENGTH = 200_000;

type SkillRouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: SkillRouteContext) {
  const { id } = await context.params;
  try {
    return Response.json(await getSkillRepository().get(id));
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function PUT(request: Request, context: SkillRouteContext) {
  const { id } = await context.params;
  const body = await readJsonObject(request);
  if (!body || typeof body.content !== 'string') {
    return Response.json({ error: 'Send the SKILL.md content as text.' }, { status: 400 });
  }
  if (body.content.length > MAX_CONTENT_LENGTH) {
    return Response.json({ error: 'SKILL.md is larger than 200,000 characters.' }, { status: 413 });
  }

  try {
    return Response.json(await getSkillRepository().save(id, body.content));
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: SkillRouteContext) {
  const { id } = await context.params;
  try {
    await getSkillRepository().remove(id);
    return Response.json({ ok: true });
  } catch (error) {
    return repositoryErrorResponse(error);
  }
}
