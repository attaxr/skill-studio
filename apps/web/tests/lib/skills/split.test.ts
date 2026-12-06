import { describe, expect, it } from 'vitest';
import { parseSplit } from '@/lib/skills/split';

const answer = [
  '=== FILE: SKILL.md ===',
  '---\nname: pdf\ndescription: Work with PDFs.\n---\n# PDF\nRead references/forms.md when filling forms.',
  '=== FILE: references/forms.md ===',
  '# Forms\nDetails.',
].join('\n');

describe('parseSplit', () => {
  it('reads SKILL.md and the reference files', () => {
    const result = parseSplit(answer, 'pdf');
    expect(result).toEqual({
      skill: '---\nname: pdf\ndescription: Work with PDFs.\n---\n# PDF\nRead references/forms.md when filling forms.\n',
      files: [{ path: 'references/forms.md', content: '# Forms\nDetails.\n' }],
    });
  });

  it('rejects renamed skills, unsafe paths and answers without files', () => {
    expect(parseSplit(answer, 'pdf-tools')).toHaveProperty('error');
    expect(parseSplit(answer.replace('references/forms.md ===', '../forms.md ==='), 'pdf')).toHaveProperty('error');
    expect(parseSplit(answer.split('=== FILE: references')[0], 'pdf')).toHaveProperty('error');
  });
});
