import { describe, expect, it } from 'vitest';
import { checkFilePath } from '@/lib/skills/files';

describe('checkFilePath', () => {
  it('accepts files in the conventional folders', () => {
    expect(checkFilePath(' ./references/api-errors.md ')).toEqual({ ok: true, path: 'references/api-errors.md' });
    expect(checkFilePath('scripts\\check.py')).toEqual({ ok: true, path: 'scripts/check.py' });
  });

  it('rejects paths outside the skill folder or the conventional folders', () => {
    for (const path of ['SKILL.md', 'references/../SKILL.md', '/etc/passwd', 'notes/todo.md', 'references/', 'references/a b.md']) {
      expect(checkFilePath(path).ok).toBe(false);
    }
  });
});
