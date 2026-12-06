import { fetchQuery } from '@/lib/server/convex';
import type { NextRequest } from 'next/server';
import { api } from '@/convex/_generated/api';

// Read-only, for agents that update installed skills. In-app reads and writes go through Convex and Server Actions.
export async function GET(request: NextRequest) {
  const skills = await fetchQuery(api.skills.exportAll, {});
  const origin = request.nextUrl.origin;
  return Response.json({
    skills: skills.map((skill) => ({
      name: skill.name,
      slug: skill.slug,
      category: skill.categoryName,
      updatedAt: skill.updatedAt,
      url: `${origin}/api/skills/${encodeURIComponent(skill.slug)}`,
      files: skill.files.map((file) => ({
        path: file.path,
        url: `${origin}/api/skills/${encodeURIComponent(skill.slug)}/files/${file.path}`,
      })),
    })),
  });
}
