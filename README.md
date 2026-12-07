<div align="center">

<img src="apps/web/public/icon.svg" alt="Skill Studio" width="72" height="72" />

# Skill Studio

**Write, review and export agent skills (`SKILL.md` files) in one place.**

[Features](#features) • [Setup](#setup) • [Usage](#usage) • [Issues](#issues) • [Contributing](#contributing) • [License](#license)

</div>

Skill Studio is an editor for agent skills. It checks each skill with fast, rule-based language analysis and an optional AI review that runs through your own provider. When the skills are ready, you export them to a folder, ready to copy into a project.

> [!NOTE]
> **A word of honesty before you go further.** I didn't build this to be a public project. I vibe coded it with Claude Opus 5.5 because I wanted a tool to help me write and improve the skills for my hackbot, and I wanted it working quickly.
>
> That means the code is probably not clean. The goal was to have something up and running, not something polished: expect rough edges, uneven structure, and parts that would look different if I'd written them by hand with more time. It does the job I need it for, and I'm sharing it as it is. Use it, fork it, or learn from it, but don't treat it as an example of how to build an app like this.

![The Skill Studio editor with problems underlined in the text and the Issues list beside it](docs/screenshots/editor.png)

## Features

### Write

- **Markdown editor** with autosave, undo and redo, and a live preview.
- **Problems underlined in the text.** Hover one to see what's wrong and fix it on the spot.
- **Resizable layout.** The editor and the analysis sidebar sit side by side, or one above the other on smaller screens. Drag the divider to resize them, and each panel scrolls on its own.
- **Outline tools** to add, move and delete sections.
- **Bundled files.** Keep `references/`, `scripts/` and `assets/` files with a skill.

![Hovering an underlined problem shows the issue, its advice, and the Suggest a fix and Rewrite with a prompt buttons](docs/screenshots/hover-card.png)

### Check

Rule-based checks run as you type and need no AI:

| Area | What it looks for |
| --- | --- |
| Frontmatter | Valid YAML, a correct `name` and a `description` that says when to use the skill. |
| Structure | A top-level heading, skipped heading levels, empty or duplicate sections, and documents too long to load well. |
| Writing clarity | Filler words, wordy phrases like "perform an analysis of", vague wording, unclear references like "it", and the reading level (Flesch–Kincaid). |
| Instruction quality | Hedged or conflicting instructions, steps not written as commands, and missing triggers, workflow or examples. |
| Redundancy | Repeated sentences and sections that cover the same ground. |
| Grammar and mechanics | Spelling, grammar, subject–verb agreement, spacing and punctuation, and consistent terminology. |
| Natural writing | Stock phrases, repetitive openers, passive voice, repeated words, mixed MUST/must and heavy use of em dashes. |

The **Score** tab rates each area out of 100. The **Issues** list can be filtered by **Rules** and **Style**, and every tab shows a count.

![The Score tab with an overall score and a score for each area](docs/screenshots/score.png)

### Fix

- **One-click fixes** for most findings, or **Fix all** at once. Undo reverts any of them.
- **Replace dashes** swaps em dashes for commas in one step, leaving code untouched.
- **Suggest a fix** asks the AI to rewrite the whole sentence around a finding, using the full skill as context.
- **Rewrite with a prompt.** From a hovered problem, describe the change you want and the AI rewrites that sentence.
- **Split into reference files** moves detail out of a long `SKILL.md` into linked files.
- **Dismiss** findings you disagree with, and restore them later.
- Skill names are never changed.

### Use AI (optional)

- **AI review** checks the whole skill for unclear steps, conflicting rules and filler.
- **Prompt bar.** Describe what to add or change, and the AI writes it into the skill. **Enhance** turns a short request into a clearer prompt first.
- **Selection actions.** Select text to **Improve**, **Clarify**, **Shorten**, **Expand** or **Rewrite** it.
- **Checked output.** Prompt bar and **Suggest a fix** rewrites run through the app's own rules, and any problems go back to the model before you see the result.
- **You stay in control.** You see every AI change before it's applied.

![Selected text with the Improve, Clarify, Shorten, Expand and Rewrite actions, and the prompt bar ready to rewrite it](docs/screenshots/selection-actions.png)
- **Your own provider.** OpenAI, Anthropic, Gemini, Mistral, Z.ai, or any OpenAI- or Anthropic-compatible endpoint. API keys are encrypted on the server.

### Manage and share

- **Library** with search, categories, a health score for each skill, and **Fix all** across skills.
- **Import** from a folder, a ZIP or a GitHub repository.
- **Export** to a folder or a ZIP, optionally grouped by category. The export can include `UPDATE_SKILLS.md`, a prompt that tells a coding agent how to update the skills already installed in a project.
- **Read-only API for agents.** `/api/skills` lists the skills, `/api/skills/<name>` returns one, and `/api/skill-guide` serves the authoring guide agents follow when they edit skills.

![The skills library with search, categories, import, export and Fix all](docs/screenshots/library.png)

## Setup

You need [Node.js](https://nodejs.org) 22 or later and [pnpm](https://pnpm.io).

1. Install the dependencies:

   ```bash
   pnpm install
   ```

2. Set up the Convex backend. This creates a local deployment, pushes the functions and writes `NEXT_PUBLIC_CONVEX_URL` to `apps/web/.env.local`.

   ```bash
   pnpm --filter web exec convex dev --once
   ```

3. Set the key that encrypts saved API keys and tokens. It must be 32 random bytes, encoded as base64:

   ```bash
   pnpm --filter web exec convex env set SKILL_STUDIO_ENCRYPTION_KEY "$(openssl rand -base64 32)"
   ```

4. Start Convex and the app together, then open <http://localhost:3000>:

   ```bash
   pnpm dev
   ```

> [!IMPORTANT]
> If you change or lose `SKILL_STUDIO_ENCRYPTION_KEY`, the saved provider keys and GitHub token can no longer be decrypted. Save them again in Settings.

## Usage

1. **Add skills.** Choose **New skill**, **Import** a folder or ZIP of `SKILL.md` files, or connect GitHub in **Settings**. To try the app first, use **Add starter skills**.
2. **Edit and review.** Open a skill. Findings are underlined in the text and listed in the **Issues** tab. Hover an underline, or choose **Show in text** in the list, then apply its fix. The **Score** tab shows the reading level and a score for each area.
3. **Use AI (optional).** In **Settings**, add a provider with its model ID and API key, and select **Used for AI**. Then choose **Review** in the editor, or select text to have it shortened, clarified or rewritten. You see each AI change before it is applied.
4. **Export.** In the library, choose **Export**, then **Save to folder…** or **Download ZIP**. To update skills already installed in a project, give `UPDATE_SKILLS.md` to your coding agent.

> [!TIP]
> All checks except AI review work without a provider.

To run the tests, the benchmarks or a production build:

```bash
pnpm test
pnpm bench
pnpm build
```

## Deploy with Docker

The Docker setup runs the app with a self-hosted [Convex backend](https://github.com/convex/convex-backend) and its dashboard. You need Docker with Compose v2.

```bash
# Linux or macOS
./scripts/deploy.sh
```

```powershell
# Windows
.\scripts\deploy.ps1
```

The script creates `.env` from `.env.example`, generates a backend secret, pushes the Convex functions and starts the app at <http://localhost:3000>. The dashboard runs at <http://localhost:6791>; sign in with the admin key the script prints. Run the script again to redeploy. Your data stays in the `data` Docker volume.

To deploy on a server, set `CONVEX_CLOUD_ORIGIN` and `CONVEX_SITE_ORIGIN` in `.env` to the public URLs of ports 3210 and 3211 before you run the script. The app bakes `CONVEX_CLOUD_ORIGIN` into the browser code at build time.

## MCP server

Agents can lint, fix, import and export skills through the MCP server at `/api/mcp`. It speaks the 2026-07-28 protocol and falls back to the 2025 protocol for older clients.

1. Optional: set a token in `apps/web/.env.local` and restart `pnpm dev`. Without one, the endpoint needs no auth, so anything that can reach the port can edit your skills. Set a token before you expose the app beyond your own machine.

   ```bash
   SKILL_STUDIO_MCP_TOKEN=<output of: openssl rand -base64 32>
   ```

2. Set the same token in the shell that starts your agent. The project configs below read it from `SKILL_STUDIO_MCP_TOKEN`, so no secret is committed. If the server runs without a token, set the variable to any value: the server then ignores it, but some clients refuse to start when it is missing.

   ```bash
   export SKILL_STUDIO_MCP_TOKEN=<token>        # Linux or macOS
   ```

   ```powershell
   $env:SKILL_STUDIO_MCP_TOKEN = '<token>'      # Windows PowerShell
   ```

3. Open the repository in your agent. Each one reads its own project config, and every config reads the token from `SKILL_STUDIO_MCP_TOKEN`:

   | Agent | Config file | First run |
   | --- | --- | --- |
   | Claude Code | [`.mcp.json`](.mcp.json) | Approve the project server when asked, then run `/mcp` to check it. |
   | VS Code (Copilot) | [`.mcp.json`](.mcp.json) | Reads the same workspace-root file. To change the header, edit the JSON: the settings form rejects `${...}` references. |
   | Codex | [`.codex/config.toml`](.codex/config.toml) | Trust the project, or Codex skips its config. |
   | opencode | [`opencode.json`](opencode.json) | Nothing to do. Run `opencode mcp list` to check it. |
   | Cursor | [`.cursor/mcp.json`](.cursor/mcp.json) | Turn the server on in **Settings → MCP**. |
   | Gemini CLI | [`.gemini/settings.json`](.gemini/settings.json) | Run `/mcp` to check it. |

4. Optional: copy [`apps/web/skills/skill-studio-mcp`](apps/web/skills/skill-studio-mcp) into your agent's skills folder, for example `.claude/skills/` for Claude Code. The skill teaches the find, lint, fix and report workflow. Before a fix run, it asks which report format you want: HTML, JSON or Markdown.

> [!NOTE]
> The configs point at `http://localhost:3000`, the `pnpm dev` and Docker default. If the app runs somewhere else, change the URL in the config.

### Use the server from another project

To use the server from another project, copy the matching config file into that project. In Claude Code, you can instead add the server once for all projects:

```bash
claude mcp add --scope user --transport http skill-studio http://localhost:3000/api/mcp --header "Authorization: Bearer $SKILL_STUDIO_MCP_TOKEN"
```

> [!WARNING]
> This command writes the token value into your user config (`~/.claude.json`). Run it again when you change the token.

### Tools

The tools marked **AI** use the AI provider set in **Settings**. The other tools run only the built-in rules.

| Group | Tool | What it does | AI |
| --- | --- | --- | --- |
| Find and read | `find_skills` | List or search the library, optionally ranked by score. Returns the ids that the other tools take. | |
| | `read_skill` | Get a skill's `SKILL.md`, its bundled files and, optionally, its saved versions. | |
| Check | `lint_skills` | Score skills and list each open finding, with whether a built-in fix exists. Also lints unsaved `SKILL.md` text. | Optional |
| | `check_grammar` | Run the grammar, wording and AI-phrasing rules on any text, such as a description or a draft. | |
| | `dismiss_finding` | Mark a finding as a false positive, or restore all dismissed findings. | |
| Fix and edit | `fix_skills` | Fix all on one or many skills: the rule fixes first, then AI fixes for what the rules miss. Can preview without saving. | Optional |
| | `rewrite_passage` | Improve, clarify, shorten, expand or rewrite one passage. | Yes |
| | `split_skill` | Move long sections into `references/` files to fix the skill-length findings. | Yes |
| | `write_skill` | Create a skill, or save a new version of one. | |
| | `write_skill_file` | Create, replace or delete a file under `references/`, `scripts/` or `assets/`. | |
| | `restore_skill_version` | Restore an earlier version, for example to undo a fix run. | |
| Import and report | `import_skills` | Import `SKILL.md` files, a ZIP archive or a GitHub repository. | |
| | `export_skills` | Get skills with their bundled files, ready to write to a skills folder. | |
| | `build_report` | Build a report of a fix run as HTML, JSON or Markdown. | |

![Claude Code connected to the skill-studio MCP server, listing its 14 tools grouped by find and read, check, fix and edit, and import and report](docs/screenshots/mcp-server.png)

## Issues

Found a bug or have an idea? [Open an issue](https://github.com/attaxr/skill-studio-app/issues). For a bug, include:

- The steps to reproduce it.
- What you expected to happen.
- Your browser.
- Any errors from the browser console or the `convex dev` output.

## Contributing

Contributions are welcome.

1. Fork the repository and create a branch from `main`.
2. Make your change and add tests for any new logic. See [AGENTS.md](AGENTS.md) for the conventions.
3. Check that `pnpm test` and `pnpm build` pass.
4. Open a pull request that describes the change and how you tested it.

For large changes, open an issue first so the approach can be agreed before you start.

## License

Skill Studio is released under the [MIT License](LICENSE).
