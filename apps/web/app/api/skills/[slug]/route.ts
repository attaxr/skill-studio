import { fetchQuery } from '@/lib/server/convex';
import { api } from '@/convex/_generated/api';

export async function GET(_request: Request, { params }: RouteContext<'/api/skills/[slug]'>) {
  const { slug } = await params;
  const skill = await fetchQuery(api.skills.getBySlug, { slug });
  if (!skill) return new Response(`No skill with the folder name "${slug}".`, { status: 404 });
  return new Response(skill.content, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}
