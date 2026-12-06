import { fetchQuery } from '@/lib/server/convex';
import { api } from '@/convex/_generated/api';

export async function GET(_request: Request, { params }: RouteContext<'/api/skills/[slug]/files/[...path]'>) {
  const { slug, path } = await params;
  const skill = await fetchQuery(api.skills.getBySlug, { slug });
  const filePath = path.join('/');
  const file = skill?.files.find((candidate) => candidate.path === filePath);
  if (!file) return new Response(`No file "${filePath}" in the skill "${slug}".`, { status: 404 });
  const type = filePath.endsWith('.md') ? 'text/markdown' : 'text/plain';
  return new Response(file.content, { headers: { 'content-type': `${type}; charset=utf-8` } });
}
