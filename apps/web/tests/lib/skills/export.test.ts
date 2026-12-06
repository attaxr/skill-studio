import { describe, expect, it } from 'vitest';
import { parseSkillFile } from '@/lib/skills/import';
import { buildExportFiles, PROMPT_FILE_NAME } from '@/lib/skills/export';

const skills = [
  { slug: 'incident-summaries', name: 'Incident Summaries', content: '---\nname: Incident Summaries\ndescription: Summarise incidents for on-call.\n---\n# A\n', categoryName: 'Ops Tools' },
  { slug: 'pdf', name: 'pdf', content: '---\nname: pdf\ndescription: Work with PDF files of any kind.\n---\n# B\n', categoryName: null },
];

describe('export', () => {
  it('writes one SKILL.md per skill folder, flat by default', () => {
    const files = buildExportFiles(skills, { groupByCategory: false, includePrompt: false });
    expect(files.map((file) => file.path)).toEqual(['incident-summaries/SKILL.md', 'pdf/SKILL.md']);
  });

  it('groups by category folder and adds the update prompt', () => {
    const files = buildExportFiles(skills, { groupByCategory: true, includePrompt: true });
    expect(files.map((file) => file.path)).toEqual([
      'ops-tools/incident-summaries/SKILL.md',
      'uncategorized/pdf/SKILL.md',
      PROMPT_FILE_NAME,
    ]);
    const prompt = files.at(-1)!.content;
    expect(prompt).toContain('`Incident Summaries`');
    expect(prompt).toContain('Never rename a skill');
  });

  it('tells agents where to fetch the new versions when Skill Studio has a URL', () => {
    const files = buildExportFiles(skills, { groupByCategory: false, includePrompt: true, studioUrl: 'http://localhost:3000' });
    const prompt = files.at(-1)!.content;
    expect(prompt).toContain('changed in Skill Studio');
    expect(prompt).toContain('GET http://localhost:3000/api/skills`');
    expect(prompt).toContain('| `pdf` | `pdf/SKILL.md` | none | http://localhost:3000/api/skills/pdf |');
    expect(prompt).toContain('http://localhost:3000/api/skill-guide`');
    expect(prompt).toContain('http://localhost:3000/api/skill-guide/check-skill');
  });

  it('exports bundled files beside SKILL.md and lists them in the prompt', () => {
    const withFiles = [{ ...skills[1], files: [{ path: 'references/forms.md', content: '# Forms\n' }] }];
    const files = buildExportFiles(withFiles, { groupByCategory: false, includePrompt: true });
    expect(files.map((file) => file.path)).toEqual(['pdf/SKILL.md', 'pdf/references/forms.md', PROMPT_FILE_NAME]);
    expect(files.at(-1)!.content).toContain('| `pdf` | `pdf/SKILL.md` | `references/forms.md` |');
    expect(files.at(-1)!.content).toContain('Creating files is part of the fix');
  });

  it('round-trips through import with the same name and category', () => {
    const [file] = buildExportFiles(skills, { groupByCategory: true, includePrompt: false });
    const parsed = parseSkillFile(file.path, file.content, 'export');
    expect(parsed.ok && parsed.skill.name).toBe('Incident Summaries');
    expect(parsed.ok && parsed.skill.categoryName).toBe('Ops Tools');
  });
});
