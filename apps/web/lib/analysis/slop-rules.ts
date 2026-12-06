import { makeFinding, matchesOf, type DocumentModel } from './document';
import { deletionFix } from './fixes';
import type { Confidence, Finding, TextFix } from './types';

interface PhraseRule {
  pattern: RegExp;
  confidence: Confidence;
  title: string;
  suggestion: string;
}

const STOCK_PHRASES: readonly PhraseRule[] = [
  {
    pattern: /\bplays? an? (?:crucial|vital|key|pivotal|important|significant|central) role\b/gi,
    confidence: 'medium',
    title: 'Stock phrase “plays a key role”',
    suggestion: 'Name the specific effect, or delete the sentence.',
  },
  {
    pattern: /\bin the realm of\b/gi,
    confidence: 'high',
    title: 'Stock phrase “in the realm of”',
    suggestion: 'Name the domain directly.',
  },
  {
    pattern: /\ba (?:wide|broad|vast) (?:range|array|variety) of\b|\ba (?:myriad|plethora) of\b/gi,
    confidence: 'medium',
    title: 'Vague quantifier',
    suggestion: 'List the actual items, or use a specific count.',
  },
  {
    pattern: /\bdeep dive\b|\bdive (?:in|into|deeper)\b/gi,
    confidence: 'high',
    title: 'Stock phrase “dive into”',
    suggestion: 'Start directly with the content.',
  },
  {
    pattern: /\bat the end of the day\b|\bit goes without saying\b|\bembark on (?:a|an|the)\b/gi,
    confidence: 'high',
    title: 'Stock idiom',
    suggestion: 'Delete it or state the point directly.',
  },
  {
    pattern: /\brich tapestry\b|\btapestry of\b|\ba testament to\b|\bgame-?changer\b/gi,
    confidence: 'high',
    title: 'Stock metaphor',
    suggestion: 'Replace the metaphor with the concrete fact it stands for.',
  },
  {
    pattern: /\bnavigate the (?:complexities|landscape|challenges)\b|\bunlock(?:s|ing)? the (?:full )?(?:power|potential)\b/gi,
    confidence: 'high',
    title: 'Stock phrase about complexity or potential',
    suggestion: 'Describe the action the agent should take.',
  },
  {
    pattern: /\bever-(?:evolving|changing)\b/gi,
    confidence: 'medium',
    title: 'Stock descriptor “ever-evolving”',
    suggestion: 'Remove it unless the change rate matters to the instruction.',
  },
  {
    pattern: /\b(?:seamless(?:ly)?|holistic|synergy|best-in-class)\b/gi,
    confidence: 'low',
    title: 'Marketing-style adjective',
    suggestion: 'Use a specific, checkable description instead.',
  },
];

const CHATTY_OPENER = /^(?:Certainly|Absolutely|Of course|Great question|Sure thing|Happy to help)[!,.]\s+/gm;
const CONTRAST_FRAMING = /\bIt(?:'s| is) not (?:just |merely |simply )?[^,.;\n]{2,60},\s+(?:but |it(?:'s| is) )/gi;
const INDIRECT_COPULA = /\b(?:serves|stands|acts) as (?:a|an|the) /gi;
const EM_DASH = /—/g;
const SPACED_EM_DASH = /[ 	]*—[ 	]*/g;

const REPEATED_OPENER_FLOOR = 3;
const DASH_MINIMUM = 4;
const DASH_PER_300_WORDS = 3;
const SKIPPED_OPENERS: ReadonlySet<string> = new Set(['the', 'a', 'an']);

interface SlopInput {
  rule: string;
  title: string;
  explanation: string;
  suggestion: string;
  confidence: Confidence;
  from?: number;
  to?: number;
  fix?: TextFix;
}

function slopFinding({ rule, title, explanation, suggestion, confidence, from, to, fix }: SlopInput): Finding {
  return {
    ...makeFinding({
      category: 'style',
      rule,
      severity: 'suggestion',
      title,
      explanation,
      suggestion,
      from,
      to,
      fix,
    }),
    kind: 'subjective',
    confidence,
  };
}

const AI_STYLE_EXPLANATION =
  'This wording is common in generated text and adds little instruction value. It is fine if the choice is deliberate.';

function stockPhraseFindings(model: DocumentModel): Finding[] {
  return STOCK_PHRASES.flatMap((rule) =>
    Array.from(matchesOf(model.masked, rule.pattern)).map((match) =>
      slopFinding({
        rule: 'slop-phrase',
        title: rule.title,
        explanation: AI_STYLE_EXPLANATION,
        suggestion: rule.suggestion,
        confidence: rule.confidence,
        from: match.from,
        to: match.to,
      }),
    ),
  );
}

function chattyOpenerFindings(model: DocumentModel): Finding[] {
  return Array.from(matchesOf(model.masked, CHATTY_OPENER)).map((match) =>
    slopFinding({
      rule: 'slop-chatty-opener',
      title: 'Chatty opener',
      explanation: 'Conversational openers belong in a reply to a person, not in instructions an agent reads.',
      suggestion: 'Remove it and start with the instruction.',
      confidence: 'high',
      from: match.from,
      to: match.to,
      fix: deletionFix(model.text, match.from, match.to, 'Remove opener'),
    }),
  );
}

function contrastFindings(model: DocumentModel): Finding[] {
  return [
    ...Array.from(matchesOf(model.masked, CONTRAST_FRAMING)).map((match) =>
      slopFinding({
        rule: 'slop-contrast',
        title: 'Contrast framing “not X, but Y”',
        explanation: AI_STYLE_EXPLANATION,
        suggestion: 'State what the thing is directly.',
        confidence: 'medium',
        from: match.from,
        to: match.to,
      }),
    ),
    ...Array.from(matchesOf(model.masked, INDIRECT_COPULA)).map((match) =>
      slopFinding({
        rule: 'slop-copula',
        title: 'Indirect wording “serves as”',
        explanation: AI_STYLE_EXPLANATION,
        suggestion: 'Use “is” and name the role directly.',
        confidence: 'low',
        from: match.from,
        to: match.to,
      }),
    ),
  ];
}

const FIRST_WORD = /\S+/;
const NON_LETTERS = /[^a-z]/g;

function repeatedOpenerFindings(model: DocumentModel): Finding[] {
  const { text, sentences } = model;
  const findings: Finding[] = [];
  let previous: { opener: string; to: number; streak: number } | null = null;

  for (const sentence of sentences) {
    // Read the first word only, instead of splitting the whole sentence.
    const opener =
      sentence.kind === 'prose' ? (FIRST_WORD.exec(sentence.text)?.[0].toLowerCase().replace(NON_LETTERS, '') ?? '') : '';
    if (sentence.kind !== 'prose' || !opener || SKIPPED_OPENERS.has(opener)) {
      previous = null;
      continue;
    }

    const continuesParagraph = previous !== null && !/\n[ \t]*\n/.test(text.slice(previous.to, sentence.from));
    const streak: number = previous && continuesParagraph && previous.opener === opener ? previous.streak + 1 : 1;
    previous = { opener, to: sentence.to, streak };

    if (streak === REPEATED_OPENER_FLOOR) {
      findings.push(
        slopFinding({
          rule: 'slop-repeated-opener',
          title: `Sentences keep starting with “${opener}”`,
          explanation: 'Several sentences in a row open the same way. The rhythm reads as generated and hides which point matters most.',
          suggestion: 'Vary the sentence openings, or merge the sentences into one instruction.',
          confidence: 'medium',
          from: sentence.from,
          to: sentence.to,
        }),
      );
    }
  }
  return findings;
}

/** A comma in place of each prose dash; nothing where the dash opens a line or sits before punctuation. */
function dashFixes(model: DocumentModel): TextFix[] {
  return Array.from(matchesOf(model.masked, SPACED_EM_DASH), ({ from, to }) => {
    const before = model.text.slice(model.text.lastIndexOf('\n', from - 1) + 1, from);
    const after = model.text[to] ?? '\n';
    const insert = before.trim() === '' || /[\n.,;:!?)]/.test(after) ? '' : /[,:;(]$/.test(before) ? ' ' : ', ';
    return { from, to, original: model.text.slice(from, to), insert, label: 'Replace dash' };
  });
}

function dashFindings(model: DocumentModel): Finding[] {
  const count = Array.from(matchesOf(model.masked, EM_DASH)).length;
  const density = (count / Math.max(model.words, 1)) * 300;
  if (count < DASH_MINIMUM || density < DASH_PER_300_WORDS) return [];
  return [
    slopFinding({
      rule: 'slop-dashes',
      title: `${count} em dashes`,
      explanation: 'Frequent em dashes are a common pattern in generated text. They are fine in moderation.',
      suggestion: 'Use commas, colons, or separate sentences where a dash is not doing real work.',
      confidence: 'low',
    }),
  ].map((finding) => ({ ...finding, fixes: dashFixes(model) }));
}

export function analyzeSlop(model: DocumentModel): Finding[] {
  return [
    ...stockPhraseFindings(model),
    ...chattyOpenerFindings(model),
    ...contrastFindings(model),
    ...repeatedOpenerFindings(model),
    ...dashFindings(model),
  ];
}
