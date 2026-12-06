import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  // The skill-guide routes read the authoring skill from disk.
  outputFileTracingIncludes: {
    '/api/skill-guide': ['./.claude/skills/agent-skills-authoring/**/*'],
    '/api/skill-guide/check-skill': ['./.claude/skills/agent-skills-authoring/**/*'],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
