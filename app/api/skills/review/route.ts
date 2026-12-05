import { Output, generateText } from 'ai';
import { z } from 'zod';
import { readJsonObject } from '@/lib/skills/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MODEL = 'anthropic/claude-sonnet-4.6';
const MAX_CONTENT_LENGTH = 60_000;
const MAX_FINDINGS = 15;

const reviewSchema = z.object({
  findings: z.array(
    z.object({
      category: z.enum(['clarity', 'instructions', 'redundancy', 'structure', 'style']),
      severity: z.enum(['error', 'warning', 'suggestion']),
      kind: z.enum(['objective', 'subjective']),
      confidence: z.enum(['high', 'medium', 'low']),
      title: z.string(),
      explanation: z.string(),
      suggestion: z.string(),
      quote: z.string(),
      replacement: z.string(),
    }),
  ),
});

const SYSTEM_PROMPT = [
  'You review SKILL.md files. A SKILL.md file is Markdown with YAML frontmatter that an AI agent loads and follows as instructions.',
  'Find problems that would change how well an agent performs the skill. Check for ambiguous instructions (undefined terms, vague criteria),',
  'conflicting requirements, missing trigger conditions or steps, unnecessary or repeated content, poor structure, and generic AI-style writing',
  '(filler, stock phrases, chatty openers, empty transitions).',
  'Rules:',
  '- Report only issues that matter. Do not flag a sentence merely because it is formal or well written.',
  '- Use kind "objective" for verifiable problems (contradictions, missing required information, broken structure) and "subjective" for style or judgment.',
  '- Set confidence honestly. Use "high" only when the problem is clear from the text.',
  '- quote must be copied exactly from the document, character for character, at most 300 characters, so it can be located.',
  '- replacement is improved text for the quote, or an empty string when the fix needs a decision from the author.',
  `- Return at most ${MAX_FINDINGS} findings, most important first. Return an empty list when the skill is solid.`,
].join('\n');

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (!body || typeof body.content !== 'string' || !body.content.trim()) {
    return Response.json({ error: 'Send the skill content to review.' }, { status: 400 });
  }
  if (body.content.length > MAX_CONTENT_LENGTH) {
    return Response.json({ error: 'This skill is too long for one AI review.' }, { status: 413 });
  }

  try {
    const { output } = await generateText({
      model: MODEL,
      output: Output.object({ schema: reviewSchema }),
      system: SYSTEM_PROMPT,
      prompt: `Review this SKILL.md file.\n\n<skill>\n${body.content}\n</skill>`,
    });
    return Response.json({ findings: output.findings.slice(0, MAX_FINDINGS) });
  } catch {
    return Response.json({ error: 'The AI review could not finish. Try again.' }, { status: 502 });
  }
}
