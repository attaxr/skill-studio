import { generateText } from 'ai';
import { ASSIST_ACTIONS, ASSIST_GUIDANCE, type AssistAction } from '@/lib/ai/assist-actions';
import { readJsonObject } from '@/lib/skills/http';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MODEL = 'anthropic/claude-sonnet-4.6';
const MAX_SELECTION_LENGTH = 8_000;
const MAX_DOCUMENT_LENGTH = 60_000;
const DOCUMENT_CONTEXT_LENGTH = 20_000;

const SYSTEM_PROMPT = [
  'You edit one selected passage of a SKILL.md file. The file contains instructions that an AI agent follows.',
  'Rewrite only the selected passage. Keep its meaning and every instruction and constraint.',
  'Keep identifiers, file paths, commands, code, links, and Markdown syntax intact.',
  'Match the document language and tone. Do not add requirements the author did not state.',
  'Return only the replacement text, with no preface, explanation, quotation marks, or code fence.',
].join(' ');

function isAssistAction(value: unknown): value is AssistAction {
  return typeof value === 'string' && (ASSIST_ACTIONS as readonly string[]).includes(value);
}

function cleanReplacement(text: string): string {
  return text
    .trim()
    .replace(/^```[\w-]*\n([\s\S]*?)\n```$/, '$1')
    .trim();
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if (
    !body ||
    !isAssistAction(body.action) ||
    typeof body.selection !== 'string' ||
    typeof body.document !== 'string' ||
    !body.selection.trim()
  ) {
    return Response.json({ error: 'Choose an action and send the selected text.' }, { status: 400 });
  }
  if (body.selection.length > MAX_SELECTION_LENGTH || body.document.length > MAX_DOCUMENT_LENGTH) {
    return Response.json({ error: 'The selection is too long to edit at once. Select a smaller passage.' }, { status: 413 });
  }

  const documentContext = body.document.slice(0, DOCUMENT_CONTEXT_LENGTH);
  try {
    const { text } = await generateText({
      model: MODEL,
      system: SYSTEM_PROMPT,
      prompt: [
        `Action: ${ASSIST_GUIDANCE[body.action]}`,
        '<document>',
        documentContext,
        '</document>',
        '<selection>',
        body.selection,
        '</selection>',
      ].join('\n'),
    });

    const replacement = cleanReplacement(text);
    if (!replacement) {
      return Response.json({ error: 'The AI edit came back empty. Try again.' }, { status: 502 });
    }
    return Response.json({ replacement });
  } catch {
    return Response.json({ error: 'The AI edit could not finish. Try again.' }, { status: 502 });
  }
}
