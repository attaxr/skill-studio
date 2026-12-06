---
name: skill-studio-mcp
description: Use this skill when you lint, fix, improve, import or export Agent Skills through the Skill Studio MCP server (tools such as lint_skills, fix_skills, check_grammar and build_report). It covers the lint and fix workflow, bulk fixes across the library, and the final fix report in HTML, JSON or Markdown. Use it when the user says "fix my skills", "check this skill", "clean up the library" or asks for a skill quality report.
license: MIT
---

# Skill Studio MCP

Skill Studio stores Agent Skills and scores them with its own rules: frontmatter and spec limits, grammar, readability, wording, AI-sounding phrasing, structure and overlap. Scores run from 0 to 100. The tools in this server run the same rules and fixes as the Skill Studio app.

## Before a fix run: ask for the report format

Every fix run ends with a report. Before you call `fix_skills`, ask the user which format they want:

- **HTML**: a standalone page to open in a browser or share.
- **JSON**: data for scripts or CI.
- **Markdown**: text for a pull request or an issue.

Ask with your question tool when you have one, and offer the three formats as choices. Ask once per run. When the user already named a format, use it and don't ask again.

## Workflow

1. **Find.** Call `find_skills` to get skill ids. Set `with_scores` to find the weakest skills.
2. **Lint.** Call `lint_skills` with the ids, or with no ids for the whole library. Use `min_severity: "error"` for a quick pass. Set `ai_review` only when the user asks for an AI review, because it sends one request per skill.
3. **Ask for the report format** as described above.
4. **Preview when unsure.** When the user hasn't said to apply changes, call `fix_skills` with `apply: false` first, summarize what would change, and ask before you apply.
5. **Fix.** Call `fix_skills` with `apply: true`. Omit `slugs` to fix every skill. Set `ai: false` when the user wants built-in rule fixes only. For a library of more than 50 skills, fix in batches of up to 50 ids and keep each call's `skills` array.
6. **Report.** Call `build_report` with every `skills` array from the run, joined into one array, and the chosen `format`. For a single call you can pass `report_format` to `fix_skills` instead. Save the returned `content` to a file named by `fileName` in the user's working folder, and tell the user the path.

## Other tools

- `check_grammar`: check prose that isn't a full SKILL.md, such as a description you are drafting. It returns the findings and the text with every safe fix applied.
- `rewrite_passage`: have the AI improve, clarify, shorten, expand or rewrite one quoted passage. Quote the text exactly as it appears in `read_skill`.
- `split_skill`: move long sections into `references/` files when `lint_skills` reports `skill-length` or `long-document`.
- `dismiss_finding`: mark a finding as a false positive so later runs skip it. Do this only when the user agrees the finding is wrong.
- `write_skill` and `write_skill_file`: save your own edits. Pass `expected_updated_at` from `read_skill` so you don't overwrite someone else's change.
- `import_skills` and `export_skills`: move skills in and out as SKILL.md text, a base64 ZIP or a GitHub repository.
- `restore_skill_version`: undo a fix. `read_skill` with `include_versions` lists the versions.

## Rules

- Never change a skill's `name` in its frontmatter. The fixes leave it alone; your own edits must too.
- Fixes run over the whole skill. To keep a finding as it is, dismiss it before you run `fix_skills`.
- When a tool returns an error, read the message. It says what to change. Don't repeat the same call unchanged.
- When `fix_skills` notes that the AI stopped, the other skills got rule fixes only. Tell the user, and point them to Settings in Skill Studio to check the AI provider.
- Report what changed: the number of skills fixed, the score before and after, and the findings still open. Don't claim a skill is clean while the report lists open errors.

For the specification limits and writing rules every skill must meet, read the `skill-studio://guides/agent-skills-authoring` resource.
