import { escapeRegExp, lineAt, makeFinding, matchesOf, type DocumentModel } from './document';
import { matchCase, replacementFix } from './fixes';
import type { Finding } from './types';

const SPELLING: Record<string, string> = {
  recieve: 'receive',
  recieved: 'received',
  seperate: 'separate',
  seperator: 'separator',
  occured: 'occurred',
  occurance: 'occurrence',
  definately: 'definitely',
  untill: 'until',
  wich: 'which',
  teh: 'the',
  adress: 'address',
  accomodate: 'accommodate',
  existance: 'existence',
  neccessary: 'necessary',
  begining: 'beginning',
  reponse: 'response',
  responce: 'response',
  enviroment: 'environment',
  refered: 'referred',
  dependant: 'dependent',
  succesful: 'successful',
  sucessful: 'successful',
  retreive: 'retrieve',
  lenght: 'length',
  heigth: 'height',
  becuase: 'because',
  thier: 'their',
  wierd: 'weird',
  arguement: 'argument',
  publically: 'publicly',
  commited: 'committed',
  grammer: 'grammar',
  recomend: 'recommend',
  goverment: 'government',
  independant: 'independent',
  maintainance: 'maintenance',
  occassion: 'occasion',
  writting: 'writing',
  paramter: 'parameter',
  paramters: 'parameters',
  persistant: 'persistent',
  embarass: 'embarrass',
  accross: 'across',
  alot: 'a lot',
  tomorow: 'tomorrow',
};

const CONTRACTIONS: Record<string, string> = {
  dont: "don't",
  doesnt: "doesn't",
  didnt: "didn't",
  cant: "can't",
  wont: "won't",
  isnt: "isn't",
  arent: "aren't",
  shouldnt: "shouldn't",
  wouldnt: "wouldn't",
  couldnt: "couldn't",
  hasnt: "hasn't",
  havent: "haven't",
  thats: "that's",
  theres: "there's",
};

const TERMS: ReadonlyArray<readonly [string, string]> = [
  ['github', 'GitHub'],
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['json', 'JSON'],
  ['yaml', 'YAML'],
  ['sql', 'SQL'],
  ['url', 'URL'],
  ['api', 'API'],
  ['cli', 'CLI'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['markdown', 'Markdown'],
  ['openapi', 'OpenAPI'],
  ['readme', 'README'],
  ['nodejs', 'Node.js'],
  ['pdf', 'PDF'],
  ['postgres', 'PostgreSQL'],
  ['e-mail', 'email'],
  ['web site', 'website'],
];

// Compiled once, not on every analysis.
const TERM_PATTERNS = TERMS.map(([term, canonical]) => [new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi'), canonical] as const);

const SPELLING_PATTERN = new RegExp(`\\b(${Object.keys(SPELLING).join('|')})\\b`, 'gi');
const CONTRACTION_PATTERN = new RegExp(`\\b(${Object.keys(CONTRACTIONS).join('|')})\\b`, 'gi');
const COULD_OF_PATTERN = /\b(could|would|should|must|might) of\b/gi;
const REPEATED_WORD_PATTERN = /\b([A-Za-z]+)(?:[ \t]+\1\b)+/gi;
const ARTICLE_PATTERN = /\b([Aa]) ([A-Za-z]+)\b/g;
const ARTICLE_EXCEPTION = /^(?:uni|use|usu|one|once|eu|ut|ui|url|uri)/i;
const DOUBLE_SPACE_PATTERN = /(\S) {2,}(?=\S)/g;
const SPACE_BEFORE_PUNCTUATION_PATTERN = /(\S) +([,.;:!?])/g;
const MISSING_SPACE_AFTER_COMMA_PATTERN = /\b([A-Za-z]{2,}),([A-Za-z]{2,})\b/g;
const SENTENCE_CASE_PATTERN = /([.!?])\s+([a-z][a-z'’-]*)/g;
const ABBREVIATION_BEFORE_PERIOD = /\b(?:e\.g|i\.e|etc|vs|v)\.$/i;

/** The range and fix that swap a matched word for its correct form, keeping its case. */
function correction(text: string, match: { value: string; from: number; to: number }, target: string) {
  const fix = replacementFix(text, match.from, match.to, matchCase(match.value, target), `Change to “${target}”`);
  return { from: match.from, to: match.to, fix };
}

export function analyzeGrammar(model: DocumentModel): Finding[] {
  const { text, masked } = model;
  const findings: Finding[] = [];
  const inTable = (index: number) => /^\s*\|/.test(lineAt(masked, index));

  for (const match of matchesOf(masked, SPELLING_PATTERN)) {
    const target = SPELLING[match.value.toLowerCase()];
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'spelling',
        severity: 'error',
        title: `Possible misspelling “${match.value}”`,
        explanation: `“${match.value}” is not the standard spelling.`,
        suggestion: `Change it to “${target}”.`,
        ...correction(text, match, target),
      }),
    );
  }

  for (const match of matchesOf(masked, CONTRACTION_PATTERN)) {
    const target = CONTRACTIONS[match.value.toLowerCase()];
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'contraction',
        severity: 'warning',
        title: `Missing apostrophe in “${match.value}”`,
        explanation: 'Contractions need an apostrophe to be spelled correctly.',
        suggestion: `Use “${target}”.`,
        ...correction(text, match, target),
      }),
    );
  }

  for (const match of matchesOf(masked, COULD_OF_PATTERN)) {
    const verb = match.value.split(' ')[0];
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'could-of',
        severity: 'error',
        title: `“${match.value}” should be “${verb} have”`,
        explanation: 'After a modal verb, use “have”, not “of”.',
        suggestion: `Change it to “${verb} have”.`,
        from: match.from,
        to: match.to,
        fix: replacementFix(text, match.from, match.to, `${verb} have`, `Change to “${verb} have”`),
      }),
    );
  }

  for (const match of matchesOf(masked, REPEATED_WORD_PATTERN)) {
    const word = match.value.split(/\s+/)[0];
    if (['that', 'had'].includes(word.toLowerCase())) continue;
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'repeated-word',
        severity: 'error',
        title: `Repeated word “${word}”`,
        explanation: 'The word appears twice in a row.',
        suggestion: `Keep one “${word}”.`,
        from: match.from,
        to: match.to,
        fix: replacementFix(text, match.from, match.to, word, 'Remove repeated word'),
      }),
    );
  }

  for (const match of matchesOf(masked, ARTICLE_PATTERN)) {
    if (inTable(match.from)) continue;
    const word = match.value.split(' ')[1];
    if (!/^[aeiou]/i.test(word) || ARTICLE_EXCEPTION.test(word)) continue;
    const article = match.value.charAt(0) === 'A' ? 'An' : 'an';
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'article',
        severity: 'error',
        title: `Article should be “${article.toLowerCase()}”`,
        explanation: `A word that starts with a vowel sound takes “${article.toLowerCase()}”.`,
        suggestion: `Change it to “${article} ${word}”.`,
        from: match.from,
        to: match.from + 1,
        fix: replacementFix(text, match.from, match.from + 1, article, `Change to “${article}”`),
      }),
    );
  }

  for (const match of matchesOf(masked, DOUBLE_SPACE_PATTERN)) {
    if (inTable(match.from)) continue;
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'double-space',
        severity: 'suggestion',
        title: 'Extra spaces',
        explanation: 'Two or more spaces appear between words.',
        suggestion: 'Reduce them to a single space.',
        from: match.from + 1,
        to: match.to,
        fix: replacementFix(text, match.from + 1, match.to, ' ', 'Reduce spacing'),
      }),
    );
  }

  for (const match of matchesOf(masked, SPACE_BEFORE_PUNCTUATION_PATTERN)) {
    if (inTable(match.from)) continue;
    const spacesEnd = match.to - 1;
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'space-punctuation',
        severity: 'suggestion',
        title: 'Space before punctuation',
        explanation: 'Punctuation attaches directly to the preceding word.',
        suggestion: 'Remove the space.',
        from: match.from + 1,
        to: spacesEnd,
        fix: replacementFix(text, match.from + 1, spacesEnd, '', 'Remove space'),
      }),
    );
  }

  for (const match of matchesOf(masked, MISSING_SPACE_AFTER_COMMA_PATTERN)) {
    if (inTable(match.from)) continue;
    const comma = match.from + match.value.indexOf(',');
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'missing-space',
        severity: 'suggestion',
        title: 'Missing space after comma',
        explanation: 'A comma between words should be followed by a space.',
        suggestion: 'Add a space after the comma.',
        from: comma,
        to: comma + 1,
        fix: replacementFix(text, comma, comma + 1, ', ', 'Add space'),
      }),
    );
  }

  for (const match of matchesOf(masked, SENTENCE_CASE_PATTERN)) {
    if (inTable(match.from)) continue;
    if (ABBREVIATION_BEFORE_PERIOD.test(masked.slice(0, match.from + 1))) continue;
    const word = match.value.split(/\s+/).pop() ?? '';
    const letter = match.from + match.value.length - word.length;
    findings.push(
      makeFinding({
        category: 'grammar',
        rule: 'sentence-case',
        severity: 'warning',
        title: 'Sentence starts with a lowercase letter',
        explanation: 'A new sentence begins after the full stop, question mark, or exclamation mark.',
        suggestion: 'Capitalise the first letter.',
        from: letter,
        to: letter + 1,
        fix: replacementFix(text, letter, letter + 1, word.charAt(0).toUpperCase(), 'Capitalise'),
      }),
    );
  }

  for (const [pattern, canonical] of TERM_PATTERNS) {
    for (const match of matchesOf(masked, pattern)) {
      if (match.value === canonical) continue;
      findings.push(
        makeFinding({
          category: 'grammar',
          rule: 'terminology',
          severity: 'suggestion',
          title: `Use “${canonical}”`,
          explanation: `“${canonical}” is the standard form of this term.`,
          suggestion: `Change “${match.value}” to “${canonical}”.`,
          from: match.from,
          to: match.to,
          fix: replacementFix(text, match.from, match.to, canonical, `Use “${canonical}”`),
        }),
      );
    }
  }

  return findings;
}
