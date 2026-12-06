import { describe, expect, it } from 'vitest';
import { buildDocumentModel, countMatches, countWords, matchesOf } from '@/lib/analysis/document';
import { countSyllables, measureReadability } from '@/lib/analysis/computational-rules';

// countWords and measureReadability scan char codes. These regexes define what they must match.
const WORD = /[A-Za-z0-9][A-Za-z0-9'’-]*/g;
const READABILITY_WORD = /[A-Za-z][A-Za-z'’-]*/g;

const SAMPLES = [
  '',
  'one',
  "Don't stop - it's fine.",
  'state-of-the-art, x86_64 and v2.1.0',
  "'quoted' ’curly’ -dash- --flags",
  'naïve café ÉCOLE 3rd 42',
  '___ masked ___ `code` https://example.com/a-b',
  "trailing apostrophe' and hyphen-",
];

describe('countWords', () => {
  it.each(SAMPLES)('matches the word regex for %j', (text) => {
    expect(countWords(text)).toBe(text.match(WORD)?.length ?? 0);
  });
});

describe('measureReadability', () => {
  it('counts the same words and syllables as the word regex', () => {
    const text = SAMPLES.filter(Boolean).map((sample) => `${sample}.`).join(' ');
    const model = buildDocumentModel(`# Title\n\n${text}\n`, 'sample');
    const words = model.sentences.flatMap((sentence) => sentence.text.match(READABILITY_WORD) ?? []);
    const syllables = words.reduce((sum, word) => sum + countSyllables(word), 0);
    const score = measureReadability(model.sentences);
    expect(score?.wordsPerSentence).toBe(Math.round((words.length / model.sentences.length) * 10) / 10);
    expect(score?.syllablesPerWord).toBe(Math.round((syllables / words.length) * 100) / 100);
  });
});

describe('matchesOf and countMatches', () => {
  it('reject a pattern without the g flag', () => {
    expect(() => [...matchesOf('abc', /b/)]).toThrow(TypeError);
    expect(() => countMatches('abc', /b/)).toThrow(TypeError);
  });

  it('step past empty matches and leave lastIndex at 0', () => {
    const pattern = /x*/g;
    expect([...matchesOf('axb', pattern)].map((match) => [match.from, match.to])).toEqual([...'axb'.matchAll(/x*/g)].map((match) => [match.index, match.index + match[0].length]));
    expect(countMatches('axb', pattern)).toBe([...'axb'.matchAll(/x*/g)].length);
    expect(pattern.lastIndex).toBe(0);
  });

  it('allow the same pattern to be used inside the loop', () => {
    const pattern = /a/g;
    const outer: number[] = [];
    for (const match of matchesOf('aXa', pattern)) {
      outer.push(match.from);
      expect(countMatches('aaa', pattern)).toBe(3);
    }
    expect(outer).toEqual([0, 2]);
  });
});
