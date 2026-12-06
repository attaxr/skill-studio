import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** null when the request may proceed, otherwise the response to send. Without a configured token, every request may proceed. */
export function authorize(request: Request, token = process.env.SKILL_STUDIO_MCP_TOKEN): Response | null {
  // Open by default for local single-user use; set the token before exposing the port to anything else.
  if (!token) return null;
  const presented = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]?.trim() ?? '';
  if (presented && timingSafeEqual(digest(presented), digest(token))) return null;
  return Response.json(
    { error: 'Send the token from SKILL_STUDIO_MCP_TOKEN as Authorization: Bearer <token>.' },
    { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="skill-studio"' } },
  );
}
