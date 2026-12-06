import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone. Local and Vercel builds keep the default output.
  ...(process.env.NEXT_OUTPUT === 'standalone' && {
    output: 'standalone',
    outputFileTracingRoot: path.resolve(process.cwd(), '../..'),
  }),
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  // The skill-guide routes read the authoring skill from disk.
  outputFileTracingIncludes: {
    '/api/skill-guide': ['./skills/agent-skills-authoring/**/*'],
    '/api/skill-guide/check-skill': ['./skills/agent-skills-authoring/**/*'],
    '/api/mcp': ['./skills/agent-skills-authoring/**/*', './skills/skill-studio-mcp/**/*'],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
