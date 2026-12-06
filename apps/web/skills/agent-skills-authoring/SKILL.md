---
name: agent-skills-authoring
description: Use this skill whenever you create, edit, review, or update an Agent Skill, meaning a SKILL.md file with YAML frontmatter, including applying a Skill Studio export to installed skills, suggesting changes to a skill, or fixing frontmatter warnings. It covers the agentskills.io specification limits (name, description, compatibility, metadata, body length), how to write instructions agents follow, and how to validate a skill before saving. Use it even when the user only says "update my skills", "tidy this skill", or "why won't this skill load".
license: MIT
---

# Authoring Agent Skills

A skill is a folder with a `SKILL.md`: YAML frontmatter, then Markdown instructions. Agents load only `name` and `description` at startup, read the body when the skill activates, and open bundled files only when the body tells them to. Every rule below follows from that.

## Rules for Skill Studio skills

- Never change a skill's `name` or its folder name, even when they break the naming rules or don't match each other. Other agents and users find skills by these. Report the mismatch instead.
- When updating installed skills, write `SKILL.md` and the bundled files Skill Studio lists for that skill. Leave every other file alone and never delete files.
- Keep the author's wording, identifiers, commands, paths and examples unless the task is to change them. Suggest; don't rewrite what you weren't asked to.
- Never add requirements the author didn't state.

## Frontmatter limits

| Field | Required | Limit |
| --- | --- | --- |
| `name` | Yes | 1–64 characters: `a-z`, `0-9` and single hyphens, not at the start or end. Should match the folder name. |
| `description` | Yes | 1–1024 characters. Says what the skill does and when to use it. |
| `license` | No | Short: a license name or a bundled file name. |
| `compatibility` | No | 1–500 characters. Only for real environment needs (tools, network). Most skills omit it. |
| `metadata` | No | A map of string keys to string values. Quote numbers: `version: "1.0"`. |
| `allowed-tools` | No | One space-separated string, like `Bash(git:*) Read`. Experimental. |

Other top-level fields aren't in the specification. Leave existing ones in place (a client may rely on them) but don't add new ones; put custom data under `metadata`.

How serious each problem is, matching how agents load skills:

- **Skill won't load:** missing or empty `description`, or YAML that doesn't parse. Fix these first.
- **Warning, still loads:** a `name` that breaks the format, is over 64 characters, or doesn't match the folder; an optional field over its limit; non-string `metadata` values; a body over the length limit.

YAML gotcha: a value containing `: ` breaks parsing. Quote it, or use a folded block:

```yaml
description: "Use when: an incident closes."
description: >
  Use when an incident closes and the team needs a timeline.
```

## Writing the description

The description alone decides whether the skill activates.

- Start with when to act: "Use this skill when…", not "This skill is…".
- Name the user's intent and the situations, including ones that don't use the skill's keywords.
- Lean towards listing more contexts rather than fewer; agents under-trigger skills.
- Stay well under 1024 characters. A few sentences is right.

## Writing the body

- Keep the body under 500 lines and about 5,000 tokens. If it's longer, split it (see below). Keep references one level deep.
- Add what the agent wouldn't know: project conventions, exact commands, edge cases. Cut what it already knows.
- Give one default with an escape hatch, not a menu of options.
- Teach the approach for a class of tasks, not the answer to one example.
- Be strict only where the task is fragile (exact commands, irreversible steps); elsewhere explain why and let the agent judge.
- A **Gotchas** section of concrete corrections is often the most valuable part. When you correct an agent, add the correction there.
- Use a template for required output formats and a checklist for multi-step workflows.
- Refer to bundled files with relative paths from the skill root, like `scripts/check_skill.py`.

## Splitting a long skill

A body over the length limit is fixed by creating files, not by cutting instructions. Creating files is part of the fix.

1. Keep in `SKILL.md`: the frontmatter, the overview, the core workflow and the rules every run needs.
2. Move detail an agent needs only sometimes (long reference tables, API details, edge cases, extended examples, variants) into `references/<topic>.md`, one topic per file, with lowercase hyphenated names. Move the text as it is.
3. For each new file, add one line to `SKILL.md` that names it by path and says when to read it, like "Read `references/<topic>.md` when the API returns a non-200 status."
4. Put runnable code in `scripts/` and templates or static files in `assets/`.
5. Validate. The checker warns about files that `SKILL.md` mentions but that don't exist.

In Skill Studio, the **Split into reference files** button on the length warning does this with AI, and the **Files** tab lists, adds and edits bundled files. Agents fetch them from `GET /api/skills/<slug>/files/<path>`.

## Suggesting changes

When reviewing or editing a skill in Skill Studio or anywhere else:

1. Quote the exact text you want to change, so it can be found and replaced.
2. Make the smallest edit that fixes the problem, in the document's own style.
3. Say why in one sentence: what an agent would get wrong without the change.
4. Report frontmatter warnings separately from writing suggestions.

## Gotchas

- Identifiers stay as written. Tool names, commands, file paths and API routes like `gzip`, `npm run build` and `/api/v2/orders` are not words to capitalise or correct, even at the start of a sentence.
- Style-guide skills quote the phrases they forbid ("never write *utilize*"). Those quotes are examples, not mistakes; leave them.
- Spacing in code is meaningful: `...`, query strings like `?page=2` and comma-separated arguments like `--tags=a,b,c` must keep their exact spacing.
- A sentence that repeats an earlier one may be deliberate, like a "Report:" line in each section. Ask before deleting repeated content.

## Validate before you save

1. Edit the skill.
2. Run `python scripts/check_skill.py <skill-folder>` (from this skill's folder). It needs only Python 3, and uses PyYAML when installed. If `skills-ref` is installed, `skills-ref validate <skill-folder>` works too.
3. Fix every error, and fix or report each warning.
4. Repeat until no errors remain. Report the warnings you left and why.
