<div align="center">

<img src="public/icon.svg" alt="Skill Studio" width="72" height="72" />

# Skill Studio

**Write, review and export agent skills (`SKILL.md` files) in one place.**

[Features](#features) • [Setup](#setup) • [Usage](#usage) • [Issues](#issues) • [Contributing](#contributing) • [License](#license)

</div>

Skill Studio is an editor for agent skills. It checks each skill with fast, rule-based language analysis and an optional AI review that runs through your own provider. When the skills are ready, you export them to a folder, ready to copy into a project.

## Features

- **Markdown editor** with autosave, undo, a live preview, and problems underlined in the text.
- **Rule-based checks** that run on every keystroke and need no AI:
  - Frontmatter and YAML validity.
  - Structure and outline.
  - Reading level, measured with the Flesch–Kincaid formula.
  - Steps not written as commands.
  - Wordy phrases (nominalizations), such as "perform an analysis of".
  - Unclear references, subject–verb agreement, and mixed MUST/must.
- **AI review and selection edits** through the provider you choose in Settings: OpenAI, Anthropic, Gemini, Mistral, Z.ai, or any OpenAI-compatible endpoint. Keys are encrypted on the server.
- **One-click fixes** for most findings. Skill names are never changed.
- **Library** with search, categories, and import from a folder, a ZIP or GitHub.
- **Export** to a folder or a ZIP, optionally grouped by category. The export can include `UPDATE_SKILLS.md`, a prompt that tells a coding agent how to update the skills already installed in a project.

## Setup

You need [Node.js](https://nodejs.org) 22 or later and [pnpm](https://pnpm.io).

1. Install the dependencies:

   ```bash
   pnpm install
   ```

2. Start the Convex backend. The first run creates a local deployment and writes `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. Keep it running.

   ```bash
   pnpm exec convex dev
   ```

3. Set the key that encrypts saved API keys and tokens. It must be 32 random bytes, encoded as base64:

   ```bash
   pnpm exec convex env set SKILL_STUDIO_ENCRYPTION_KEY "$(openssl rand -base64 32)"
   ```

4. In a second terminal, start the app and open <http://localhost:3000>:

   ```bash
   pnpm dev
   ```

> [!IMPORTANT]
> If you change or lose `SKILL_STUDIO_ENCRYPTION_KEY`, the saved provider keys and GitHub token can no longer be decrypted. Save them again in Settings.

## Usage

1. **Add skills.** Choose **New skill**, **Import** a folder or ZIP of `SKILL.md` files, or connect GitHub in **Settings**. To try the app first, use **Add starter skills**.
2. **Edit and review.** Open a skill. Findings appear in the **Issues** tab: choose **Show in text** to jump to one, or apply its fix. The **Score** tab shows the reading level and a score for each area.
3. **Use AI (optional).** In **Settings**, add a provider with its model ID and API key, and select **Used for AI**. Then choose **Review** in the editor, or select text to have it shortened, clarified or rewritten. You see each AI change before it is applied.
4. **Export.** In the library, choose **Export**, then **Save to folder…** or **Download ZIP**. To update skills already installed in a project, give `UPDATE_SKILLS.md` to your coding agent.

> [!TIP]
> All checks except AI review work without a provider.

To run the tests or build for production:

```bash
pnpm test
pnpm build
```

## Issues

Found a bug or have an idea? [Open an issue](https://github.com/attaxr/skill-studio-app/issues). For a bug, include:

- The steps to reproduce it.
- What you expected to happen.
- Your browser.
- Any errors from the browser console or the `convex dev` output.

## Contributing

Contributions are welcome.

1. Fork the repository and create a branch from `main`.
2. Make your change and add tests for any new logic.
3. Check that `pnpm test` and `pnpm build` pass.
4. Open a pull request that describes the change and how you tested it.

For large changes, open an issue first so the approach can be agreed before you start.

## License

Skill Studio is released under the [MIT License](LICENSE).
