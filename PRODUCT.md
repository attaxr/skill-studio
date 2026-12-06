# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary user is the author: a security researcher who writes and improves the Agent Skills (`SKILL.md` files) a hackbot follows. They work alone, at a desk, iterating on many skills and exporting them into the projects where the agent runs. Other skill authors are welcome to fork and self-host it, but features are decided by the primary user's workflow first.

Coding agents are users too. They read, lint, fix, import and export skills through the read-only API (`/api/skills`, `/api/skill-guide`) and the MCP server (`/api/mcp`), and they produce fix reports for the person who asked them.

## Product Purpose

Write, review and export agent skills in one place. Each skill is checked by fast, rule-based language analysis as you type, with an optional AI review through the user's own provider. Success means skills that agents load and follow reliably: valid frontmatter, clear commands, no filler or conflicting rules, and an export that drops straight into a project.

## Positioning

- **Rules first, AI optional.** The deterministic checks and fixes need no AI. AI runs only through the user's own provider, and its output is checked by the same rules before the user sees it.
- **Built for agent skills, not general prose.** The rules target the Agent Skills specification and instructions an agent must act on: triggers, steps written as commands, hedged or conflicting rules, overlap between sections.
- **Agents are first-class users.** The same lint, fix and report pipeline the editor uses is exposed to agents through the API and the MCP server.

## Operating Context

- Runs locally: Next.js app plus a local Convex backend, started together with `pnpm dev`.
- Skills move in from a folder, a ZIP or a GitHub repository, and out to a folder or ZIP, optionally with `UPDATE_SKILLS.md` for a coding agent to apply.
- Fix runs by agents end with a report in HTML, JSON or Markdown, chosen by the user.

## Capabilities and Constraints

- Self-hosted and single user: no accounts, roles or multi-tenant features. Anything reachable over the network that can write (the MCP endpoint) is guarded by a token.
- Skill names (`name` in frontmatter and the folder name) are never changed by any fix. The author's wording, identifiers, commands and examples are preserved unless the task is to change them.
- AI providers: OpenAI, Anthropic, Gemini, Mistral, Z.ai, or any OpenAI- or Anthropic-compatible endpoint. API keys are encrypted on the server.
- Every saved change is a new version; undo and version restore must keep working for anything that edits a skill.

## Brand Commitments

- Name: Skill Studio. Icon: `apps/web/public/icon.svg` (light and dark 32px variants beside it).
- Voice: plain, direct English. No filler, hedging, stock phrases or em dashes; the product's own rules apply to its own copy.
- The README is candid that the code was built quickly for personal use; product copy must not overstate polish or adoption.

## Evidence on Hand

- Screenshots of the editor, hover card, score tab, selection actions and library in `docs/screenshots/`.
- No users, testimonials, benchmarks, customers or adoption figures exist. Never invent them in any copy or surface.

## Product Principles

1. The rules are the source of truth; AI proposes, the rules check.
2. The author stays in control: every change is visible before or after it lands, and every change can be undone.
3. What a person can do in the editor, an agent can do through the API or MCP, with the same results.
4. Respect the author's skill: fix what is wrong, never rename or rewrite what was not asked.

## Accessibility & Inclusion

WCAG 2.2 AA is a requirement. Every workflow, including the editor, hover cards, the library and generated reports, must work with a keyboard alone and with a screen reader.
