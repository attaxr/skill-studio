# AGENTS.md

Skill Studio is an editor for agent skills (`SKILL.md` files). It runs rule-based language checks and an optional AI review, and it exports skills as folders. This file is for every coding agent that works in this repo. `CLAUDE.md` only imports it.

This is a Turborepo monorepo with pnpm workspaces. The app is in `apps/web`. Put new shared code in `packages/<name>` only when a second app needs it. Until then, it stays in `apps/web/lib`.

## Commands

Run these from the repo root. Turbo runs the matching script in each package.

| Command | What it does |
| --- | --- |
| `pnpm dev` | `convex dev` plus `next dev` when `NEXT_PUBLIC_CONVEX_URL` is set |
| `pnpm build` | `next build` (cached by Turbo) |
| `pnpm test` | All unit tests (`vitest run`) |
| `pnpm bench` | All benchmarks: ops/s table and GC report |
| `scripts/deploy.sh` or `scripts\deploy.ps1` | Build and run everything in Docker (see Deployment) |
| `pnpm --filter web exec <cmd>` | Run a tool inside the app, for example `convex env set` |

`.env.local` lives in `apps/web/`. `apps/web/.env.example` lists the variables. When you add an env var that the build reads, add it to `tasks.build.env` in `turbo.json`. If you do not, the Turbo cache can serve a stale build.

## Tech stack

- **Monorepo:** Turborepo 2, pnpm 12 workspaces, LF line endings everywhere (`.gitattributes`).
- **App:** Next.js 16 (App Router, Cache Components, Partial Prefetching, React Compiler), React 19, TypeScript 7 in strict mode.
- **Backend:** Convex (database, queries, mutations, actions), with `@convex-dev/react-query` and TanStack Query on the client.
- **UI:** Tailwind CSS 4, `@ui-sdk/react`, lucide-react icons, CodeMirror 6 for the editor, react-markdown and remark-gfm for the preview.
- **Validation and parsing:** Zod 4, `yaml`.
- **MCP:** `@modelcontextprotocol/server` at `/api/mcp`.
- **Tests:** Vitest 5 for unit tests and benchmarks (`bench` fixture).
- **Code health:** fallow (`apps/web/.fallowrc.json`) for dead code, duplication and complexity.

Before you write code for a library, read its current docs. Use the Context7 tools for this. Two rules from `apps/web/AGENTS.md` apply in every task:

- **Next.js:** this version differs from your training data. Before you write Next.js code, read the guide for it in `apps/web/node_modules/next/dist/docs/`.
- **Convex:** before you write Convex code, read `apps/web/convex/_generated/ai/guidelines.md`.

## Deployment

`docker compose` runs four services: `web`, the Next.js standalone server built from `apps/web/Dockerfile`; `backend`, a self-hosted Convex backend; `dashboard`, the Convex dashboard; and `convex-deploy`, a one-shot job that pushes the Convex functions.

- Run `scripts/deploy.sh` (Linux, macOS) or `scripts\deploy.ps1` (Windows) to deploy and to redeploy. The script creates `.env` from `.env.example`, generates `INSTANCE_SECRET`, starts the backend, pushes the functions with a fresh admin key, then builds and starts the app.
- `NEXT_PUBLIC_CONVEX_URL` is inlined at build time from `CONVEX_CLOUD_ORIGIN`, the URL users' browsers reach. The server reaches Convex through `CONVEX_SERVER_URL` (`http://backend:3210`). That is why server code imports `fetchQuery`, `fetchMutation` and `fetchAction` from `@/lib/server/convex` and not from `convex/nextjs`.
- `convex-deploy.sh` sets `SKILL_STUDIO_ENCRYPTION_KEY` only on the first deploy. Do not change it later: that makes every saved API key and token unreadable.
- Convex data lives in the `data` volume. `docker compose down -v` deletes it.

## UI work: skills to use

When you create a UI component or change the UI, load these three skills first and follow them:

| Skill | Use it for | Install if missing |
| --- | --- | --- |
| `impeccable` | Design direction, layout, type, colour, critique and polish | `npx skills add pbakaus/impeccable` |
| `ui-sdk` | Choosing and composing `@ui-sdk/react` components, accessibility, keyboard and focus behaviour | `npx skills add vercel-labs/ui --skill ui-sdk` |
| `emil-design-eng` | Interaction details, motion and animation craft | `npx skills add emilkowalski/skills --skill emil-design-eng` |

Check that each skill is available before you start. If one is missing, install it with the command in the table, then load it. Do not build or restyle UI without all three. Use the house components in `components/ui` and `@ui-sdk/react` before you write a new widget.

## Naming conventions

| Thing | Convention | Example |
| --- | --- | --- |
| Files in `app/`, `components/`, `lib/` | kebab-case | `skill-editor.tsx`, `rewrite-check.ts` |
| Convex function files | camelCase, as Convex expects | `aiProviders.ts`, `aiCircuits.ts` |
| React components | PascalCase, named export | `export function SkillEditor` |
| Hooks | `use-*.ts` file, `useX` export | `use-skills.ts` → `useSkills` |
| Functions and variables | camelCase, verb first for actions | `analyzeSkill`, `applyTextChanges` |
| Types and interfaces | PascalCase, no `I` prefix | `AnalysisReport`, `TextChange` |
| Module constants | SCREAMING_SNAKE_CASE | `ASSIST_ACTIONS`, `MAX_ATTEMPTS` |
| Tests | `<source-name>.test.ts` | `tests/lib/editing/changes.test.ts` |
| Benchmarks | `<area>.bench.ts` | `tests/bench/analysis.bench.ts` |
| Branches | short kebab-case topic | `resizable-sidebar-prompt-check` |

Use named exports. Use a default export only where Next.js requires it (`page.tsx`, `layout.tsx`, `error.tsx`, `next.config.ts`). Import through the `@/` alias (it maps to `apps/web/`), not with deep `../../` paths.

Keep the product neutral. In code, AI prompts, tests and the bundled skills, use generic examples such as `gzip`, `npm run build` or `/api/v2/orders`. Do not use names taken from any one user's own tools or skills.

## Testing

All tests live in `apps/web/tests/`, and nothing else. Do not put `*.test.ts` files or `__tests__/` folders next to the source.

- The tree in `tests/` mirrors the source path. The tests for `lib/skills/fix-all.ts` go in `tests/lib/skills/fix-all.test.ts`.
- Import the code under test with `@/`, for example `import { analyzeSkill } from '@/lib/analysis'`.
- Benchmarks go in `tests/bench/*.bench.ts`. `pnpm test` does not run them. `pnpm bench` runs them.
- Read fixture files relative to `apps/web/`, because Turbo runs each task in its package folder.
- Each new branch, loop, parser, or piece of money or security logic gets a test. A bug fix gets a test that failed before the fix.

## Performance and memory

The analysis runs on every keystroke. Fix all and the MCP tools run it across whole skill libraries. So in `lib/analysis`, `lib/editing` and `lib/skills`, memory allocations and GC pauses matter more than small CPU wins. Keep allocations out of hot paths.

### Techniques to remove allocations

- **One pass, no chains.** In a hot path, replace `.map().filter().reduce()` and `[...a, ...b]` with one `for` loop that writes to one result array. Each step in a chain makes a new array.
- **Hoist constants.** Define regexes, lookup `Set`s and `Map`s, and option objects once at module scope. Do not make them again on each call.
- **Scan, don't split.** Walk the text with `indexOf`, `charCodeAt` or a sticky or global regex with `exec` and `lastIndex`. Avoid `split('\n')`, `match()` and `slice()` in loops, because each makes new strings and arrays. Pass `start`/`end` offsets, not substrings.
- **Build strings once.** Collect the parts and call `join` once at the end, or slice the source by offsets. Do not use `+=` in a loop.
- **Stable object shapes.** Set every field in the object literal, in the same order each time. Do not use `delete` and do not add fields later. This keeps V8's inline caches monomorphic.
- **No closures in loops.** Do not make arrow functions or bound callbacks in each iteration of a hot loop. Use plain loops, not `forEach` with a captured closure.
- **Preallocate and reuse.** When the size is known, size the array up front. Reuse scratch buffers in a single call. Do not return them, because they would escape.
- **Avoid hidden copies.** In hot code, do not use `Object.entries`, `Object.keys`, `Array.from` or spread on objects, or JSON round trips used as deep clones.
- **Bounded caches only.** Memoize with a size limit or a `WeakMap` keyed by the owning object. An unbounded cache is a leak, and the GC benchmark fails on it.
- **React:** the React Compiler memoizes components. Do not add `useMemo` or `useCallback` by hand. Keep expensive work out of render and in `lib/`, where it can be benchmarked.
- **Convex:** read with an index and `.take(n)` or pagination, not `.collect()` on a table that grows. Return only the fields the client uses.

### Benchmarks: ops/s, allocations, GC

Each change to a hot path needs before and after numbers.

1. Run `pnpm bench` on `main` and save the output.
2. Make the change, then run `pnpm bench` again.
3. Compare these numbers and put both runs in the PR description:
   - **ops/s** (`hz`), **mean** and **p99** from the Vitest bench table. Higher ops/s and a lower p99 are better.
   - **`gcCount` and `gcPauseMs`** from `measureGc`. These count GC runs over a fixed number of calls, so they go down when a change removes short-lived allocations.
   - **`retainedBytesPerOp`** from `measureGc`. This is the heap still held after a full GC. Above zero means a leak or a cache, and the test fails above its limit.

When you add a hot path, add a benchmark like `tests/bench/analysis.bench.ts`:

```ts
import { expect, test } from 'vitest';
import { measureGc } from './gc';

test('myFunction ops/s', async ({ bench }) => {
  await bench('myFunction', () => { myFunction(input); }).run();
});

test('myFunction GC pressure', async () => {
  const report = await measureGc(() => myFunction(input));
  expect(report.retainedBytesPerOp).toBeLessThan(1_024);
});
```

`tests/bench/gc.ts` turns on `gc()` at run time, so no Node flags are needed. To see where the allocations come from, profile one benchmark file from `apps/web`:

- `node --trace-gc node_modules/vitest/vitest.mjs bench --run tests/bench/analysis.bench.ts` prints each scavenge and mark-compact.
- `node --heap-prof ...` or `node --cpu-prof ...` writes a profile. Open it in Chrome DevTools to find the functions that allocate the most.

Do not accept a slower or more allocating change without a reason in the PR.

## Design patterns and refactoring: the AI patterns MCP server

Use the `aipatterns` MCP server before structural changes, not after them.

- **Before you add a design pattern** (factory, strategy, saga, circuit breaker, and so on): call `check_pattern_fit`. If two patterns fit, call `compare_patterns`. Before you build it, call `grill_pattern` to find the missing infrastructure, and settle the open questions with the user.
- **Before you refactor:** call `find_refactorings`, then `get_refactoring_steps`, and follow the steps.
- **When code seems wrong but you cannot name why:** call `detect_smells`, then `get_smell_treatment`.
- **When a problem is in plain words:** start with `recommend`.
- Read each entry's "Do not use it when" section. Do not apply a pattern if one of those conditions is true for this task.

The default is still the smallest change that works. Add a pattern only when the code needs it now.

## Git and GitHub

### Commits

The commit messages in `git log` set the style:

- **Subject:** imperative mood, sentence case, plain English. Say what changed for the user, not which files changed. No `feat:` or other type prefix, no trailing period, and about 72 characters at most.
  - `Add .gitattributes to keep LF line endings on every platform`
  - `Split the AI provider save handler into input checks and key storage`
  - `Fix all with AI, a live timeline with undo, and resilient AI calls`
- One commit can cover related changes. Join them with commas and "and", as in the last example.
- **Body (optional):** a blank line, then `- ` bullets wrapped at 72 characters. Each bullet says what changed and why. Say "with no change in behavior" for a pure refactor.
- **Trailer:** end with the co-author line of the agent that wrote the change, for example `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

### Branches and pull requests

- Do not commit to `main`. Make a kebab-case topic branch and open a pull request. PRs merge with a merge commit (`Merge pull request #N from ...`).
- The PR description says what changed, why, and how you tested it. For hot path changes, add the before and after `pnpm bench` output.
- Before you push, make sure `pnpm test`, `pnpm bench` and `pnpm build` pass.
- Do not commit `.env*` files (except `.env.example`), `.convex/`, `.next/`, `.turbo/` or other build output.
