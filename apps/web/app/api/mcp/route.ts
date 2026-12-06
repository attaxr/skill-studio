import { createMcpHandler } from '@modelcontextprotocol/server';
import { authorize } from '@/lib/mcp/auth';
import { createSkillStudioServer } from '@/lib/mcp/server';

// Serves the 2026-07-28 protocol, and 2025-era clients through the SDK's stateless fallback.
const handler = createMcpHandler(createSkillStudioServer, { legacy: 'stateless' });

const serve = async (request: Request) => authorize(request) ?? handler.fetch(request);

export const GET = serve;
export const POST = serve;
export const DELETE = serve;
