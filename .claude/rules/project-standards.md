# Project standards

The normative coding standards. If a skill or doc says otherwise, follow this file. The team charter (`team-charter.md`) still wins over both.

## Formatting

`.prettierrc` and `.eslintrc.cjs` are the source of truth: tabs, single quotes, semicolons, trailing commas, 100-column lines. TypeScript is preferred for new or heavily changed modules.

Prettier formats, ESLint corrects (js only). `scripts/fix-files.mjs` (`npm run fix -- <files>`) runs both; the Claude `fix-on-edit` hook and `.githooks/pre-commit` call it, so humans and AI get the same output. Enable the git hook once: `git config core.hooksPath .githooks`.

## Naming Conventions

| Type | Pattern | Example |
|------|---------|---------|
| **Function** | ^[a-z][a-zA-Z0-9]*$ | appleTree |
| **CSS Class** | ^[a-z][a-z0-9-]*$ | apple-tree |
| **Class Name** | ^[A-Z][a-zA-Z0-9]*$ | AppleTree |
| **Constant** | ^[A-Z][A-Z0-9_]*$ | APPLE_TREE |

### Function names

`YYY` is the output, `XXX` is the input.

| The function | Name | Example |
|------|---------|---------|
| Queries data (local records, a store, an upstream) for one or more results | `searchYYYByXXX` | `searchGeoByPath` |
| Maps its input to an output, pure, no data behind it | `getYYYByXXX` | `getGeoByPath` |

- Old mappings with other verbs (`toX`, `mapX`, `parseX`, `buildX`): rename them when you change their file for another reason. New code follows the rule.
- API paths use the same word: `/api/<thing>/search`.
- Many results: plural output (`searchSchoolsByName`).
- Two functions want the same name: ask why there are two definitions, and merge them if one is redundant.
- Never `find`, `lookup`, `match`, `locate` or `nearest` as the verb of a query.

## Coding style

**Default: simple over clever.** The most important rule: do not make code complex—especially for hotfixes, naming, and templates.

### Before every fix

Ask: **hotfix or root cause?**

| Choose root cause when | A hotfix is acceptable when |
|------------------------|-----------------------------|
| The bug will recur without fixing the real path | Cause is unknown and investigation is costly |
| One config, condition, or missing field explains it | Change is tiny, scoped, and reversible |
| You are adding layers (helpers, loops, rewriters) to mask a symptom | Production is blocked and you will follow up |

Prefer the **smallest change that fixes the real cause**, not the most general framework.

### Simplicity

- **One name, one source of truth** — e.g. a single `welcomeImage` in config reused by preload and the Vue template; avoid string-matching in templates.
- **Extract a function only when** the logic is genuinely common **and** used in **at least two places**. One call site → inline it; do not wrap.
- **Names match the domain** — avoid overloading `context`, `ctx`, and `exportObj` without checking what each layer already means.
- **Reuse existing utilities** (`getSrc`, `getHref`, config fields) instead of parallel logic.

### Anti-patterns

- Template loops or regex to find data that should live on `data` or config.
- New pipelines (`basePath` rewriters, extra env flags) when Vite `base` or env loading is wrong.
- Duplicating the same path or URL in two places without a shared constant.

## Reuse

Follow charter §10. The utilities to check first live in `client/src/utils/` (event, log, caches, fetchJson, stateBoundary) and `helpers/` (geo, time, format, validate, polyline, stateBoundary, url, property, article, filter, fuse…). When you add a new utility, document it.

## Docs alignment

A change to architecture, routes, scripts, ports, theme conventions or any documented path updates the matching doc in `docs/` (indexed in `docs/README.md`) in the same pass. Also update `CLAUDE.md` and `.claude/skills/` where they name it. For moves, see `rename-or-move-file.md`.
