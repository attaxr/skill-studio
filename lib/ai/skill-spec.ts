// The Agent Skills rules every Skill Studio AI feature follows. Full guide: .claude/skills/agent-skills-authoring/SKILL.md.
export const SKILL_SPEC_RULES = [
  'Follow the Agent Skills specification (agentskills.io):',
  '- Frontmatter name: 1-64 characters, lowercase a-z, 0-9 and single hyphens, matching the folder. Never change an existing name; report problems instead.',
  '- Frontmatter description: required, at most 1024 characters, says what the skill does and when to use it, phrased as "Use this skill when...".',
  '- Optional fields only: license, compatibility (at most 500 characters), metadata (string values), allowed-tools (one space-separated string). Quote any value that contains ": ".',
  '- Body: under 500 lines and about 5000 tokens. Move detail into references/ files and say when to read each one, one level deep.',
  '- Add what an agent would not know; cut what it already knows. Prefer one default over a menu of options, and concrete gotchas over general advice.',
  '- Keep identifiers, commands, paths, code and quoted examples exactly as written.',
].join('\n');
