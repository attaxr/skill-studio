import { describe, expect, it } from 'vitest';
import { trimOverlap } from '@/lib/editing/changes';


describe('trimOverlap', () => {
  const text = 'Read the log before you write the summary.';
  const quote = (part: string) => [text.indexOf(part), text.indexOf(part) + part.length] as const;

  it('drops whole words the rewrite repeats from either side of the passage', () => {
    const [from, to] = quote('log before');
    expect(trimOverlap(text, from, to, 'the full log before')).toBe('full log before');
    expect(trimOverlap(text, from, to, 'log first, before you write')).toBe('log first, before');
  });

  it('keeps partial words, punctuation and rewrites that only look alike', () => {
    const [from, to] = quote('log');
    expect(trimOverlap(text, from, to, 'he log')).toBe('he log');
    expect(trimOverlap(text, from, to, 'logs')).toBe('logs');
    expect(trimOverlap('a\n\nb', 1, 1, '\n\nnew\n\n')).toBe('\n\nnew\n\n');
  });
});
