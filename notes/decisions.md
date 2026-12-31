# Decisions

Newest first. Approval rule: team charter §9.

## 2026-12-31: Typecheck, blocking Storybook CI, tests before npm publish

- Status: approved
- chao zou approved adding typecheck and running tests before npm publish on 12/31/2026.
- What:
  - Add `npm run typecheck` (`vue-tsc --noEmit`) and a blocking CI job.
  - Make the Storybook CI job blocking after the named Storybook failures are fixed.
  - Run `npm test`, typecheck, and Storybook tests before `npm publish`. Do not publish the library in this change.
- Why: Storybook tests now pass. Type errors and a failing Storybook job must not ship.
- Files: `package.json`, `.github/workflows/test.yml`, `.github/workflows/publish-npm.yml`, `docs/README.md`, `CLAUDE.md` (if the guard allows), and the vue-tsc fixes needed for typecheck to pass.
- Approvals: user ☑ (chao zou, 12/31/2026)

## 2026-12-31: Property search stays behind sign-in

- Status: recorded (matches commit `56d5852`)
- What: property search results stay behind sign-in. Signed out, search APIs answer 401 `login_required`, search pages render without listings, and `property.get()` runs no search. Detail pages, nearby sections, trends, sitemap, and geo / school / POI search stay public.
- Why: `56d5852` already shipped this. Docs and the demo requirement must say the same. Search auth behavior is not changed.
- Files: `notes/requirements/REQ-20261201-demo-site.md`, `docs/integration/api/endpoints.md`. Product docs from `56d5852`: `docs/routes-reference.md`, `docs/property-tx-lifecycle.md`.
- Tests: `test/search.auth.test.js`

## 2026-12-31: Model routing, no visual review, stale guidance, cli.json Write deny

- Status: approved
- chao zou approved these changes on 12/31/2026.
- What:
  - Charter §0 model routing: Composer 2.5 for fetch, scripts, and data work; Grok 4.7 low for coding; Grok 4.7 medium for research and design. Never high.
  - Agents review code and text only. The user checks the look. Remove instructions that tell an agent to open the page, Storybook, or take screenshots for review. Design input the user sends (a Figma file, image, or demo) may still be read as input.
  - Fix stale guidance in one batch (skills, agents, rules, `CLAUDE.md` workflow step 4).
  - In `.cursor/cli.json`, remove only the `Write(**)` deny. Keep the git push and gh pr create denies.
- Why: first PM meeting 12/31/2026. Claude model names, screenshot review, and several skill/agent/rule lines no longer match the code or the Grok session.
- Files: `.claude/rules/team-charter.md`, `.claude/rules/html-page-blueprint.md`, `.claude/rules/global-css.md`, `.claude/rules/server-data.md`, `.claude/rules/project-standards.md`, `.claude/skills/{add-feature-flag,add-ga-event,open-data-sync,perf-audit,verify,design-to-component,geo-feedback-review,geo-vocab-evolve,poi-enrich}/SKILL.md`, `.claude/agents/{ui-ux-designer,component-developer,application-developer,code-reviewer}.md`, `CLAUDE.md`, `.cursor/cli.json`. `.cursor/skills` pointers stay pointers.
- Approvals: user ☑ (chao zou, 12/31/2026)

## 2026-12-31: Align Cursor create-api skill description

- Status: approved
- chao zou approved updating `.cursor/skills/create-api/SKILL.md` so its description matches `.claude/skills/create-api/SKILL.md` (`proxy SOA endpoints`, not Geoarea). Pointer body stays.

## 2026-12-29: Dates

- User rule: every date shown is `MM/DD/YYYY`; dates and times are timestamps; no zone in the data means the local zone, else UTC. Format questions like this get a default, not a question.
- Defaults chosen: local zone = the property's zone, by zipcode. Listing clock times stay UTC, because the recorded data proves they are. Open house hours are local.
- Still `YYYY-MM-DD`: the DatePicker value, dates in links, the loan `startDate` sent upstream.

## 2026-12-24: `api-specialist` agent drops `helpers/path.ts`

- Status: approved by the user (in chat) and applied to `.claude/agents/api-specialist.md`.
- The file had no caller and was deleted in `466d972`. Name correction only.

## 2026-12-24: Function names

- Status: approved by the user (in chat) and applied to `.claude/rules/project-standards.md`.
- Queries are `searchYYYByXXX`, mappings are `getYYYByXXX` (`YYY` output, `XXX` input). More rules only when a problem shows the need.
- Two functions that want the same name: check for a redundant definition first.
- Existing query functions are renamed now. Existing mappings with other verbs (`toX`, `mapX`, `parseX`, `buildX`) are renamed bit by bit, when their file is changed for another reason (user, 2026-12-24).

## 2026-12-24: User decisions after the integration work

- Sessions stay in the server's memory: one machine, no load balancer. A restart signs everyone out. API-05 waits until there is more than one machine.
- `APP_HOST` and `CDN_HOST`: the user sets them.
- `docker-compose.yml` mounts the boundary folder read-only. Later: boundary files, images and CSVs are all kept in this repo; how is still to be discussed.
- Unused files are deleted, but only after their replacement is complete. `_datetimepicker.scss` stays until time and datetime picking is built.
- Kept on purpose although no page calls it: the browser state boundary cache (`client/src/utils/stateBoundary.ts`) and `/api/geo/state-boundaries`. A GPS point must always give at least the state.

## 2026-12-24: Team config names that no longer exist

- Status: approved and applied (all rows but `:38` / `:43`)
- What: name corrections only, no rule meaning changes. Each old name or path is gone from the code.

| File and line                            | Now                                                             | Proposed                                                           |
| ---------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| `.claude/rules/server-data.md:16`        | row "Page section array", `data/page/<page-key>.js`             | delete the row (`data/page/` is gone)                              |
| `.claude/rules/server-data.md:21`        | "Pages and comps are read through `server/utils/localData.ts`." | delete (no such file; `server/page/` imports `data/comps/`)        |
| `.claude/rules/server-data.md:36`        | `mapSOADataToMetadata`                                          | `toListing` (`server/soa/listing/map.ts`)                          |
| `.claude/rules/server-data.md:38`, `:43` | `fullAddress`                                                   | `address`                                                          |
| `.claude/skills/create-api/SKILL.md:32`  | "normalize in `helpers/property.ts` via `mapSOADataToMetadata`" | "normalize in `server/soa/listing/map.ts` via `toListing`"         |
| `.claude/agents/api-specialist.md:31`    | "`helpers/property.ts` `mapSOADataToMetadata`"                  | "`server/soa/listing/map.ts` `toListing`"                          |
| `CLAUDE.md:28`                           | "date and time pickers will be Vue components"                  | "`DatePicker.vue` exists; time and datetime pickers are not built" |

- Added after the user's approval: `create-api` lines 30-42 put SOA response mappers in `helpers/`; since SOA-09 upstream words belong in `server/soa/<domain>/map.ts`.
- Review (docs-maintainer): approve.
- Review (application-developer, checked against the code): approve rows `server-data.md:16`, `:21`, `:36`, `create-api:32`, `api-specialist.md:31`, `CLAUDE.md:28`. Reject row `server-data.md:38`, `:43`: `fullAddress` is there as an example of a guessed alias, which is still true; our metadata has no `address` field (only `geo.address`), so the swap would change the meaning.
- Approvals: docs-maintainer ☑ · application-developer ☑ (2026-12-24, all rows but `:38` / `:43`)
- Approved by the user (2026-12-24, in chat): update the names and keep every reference in sync. `create-api` steps 3 and 4 now also say that mappers live in `server/soa/<domain>/map.ts`.

## 2026-12-24: Tracking skill matches the built code; motion rule exception

- Status: a) approved and applied · b) approved and applied
- a) PLT-01, `.claude/skills/add-ga-event/SKILL.md`:
  - Why: it says `emit('track.<name>')`, which never reaches the collector's `on('track.collector')`: a namespaced emit calls that namespace only. It also plans a `lib/analytics.ts` adapter that was not built.
  - What: `emit('track', { component, event, data })`; events and `data` keys listed in `helpers/trackEvents.ts`; collector `client/src/utils/track.ts` posts to `server/routes/api.track.ts`; GA4 is a later listener (PLT-03, needs a GA id). Per [tracking.md](../docs/integration/platform/tracking.md). The `model.track` opt-in field is dropped (nothing uses it).
  - Wait: edit after the PLT-02 code is committed.
  - Review (docs-maintainer): approve.
  - Approvals: docs-maintainer ☑ · application-developer ☑ (2026-12-24, author of the PLT-02 code; `emit` claim run against `client/src/utils/event.ts`)
  - Commit the skill with or after the PLT-02 code.
  - For PLT-03: a `track` listener gets the raw payload, so GA4 must run it through `cleanEvent` first.
- b) WF-07, `.claude/rules/design-principles.md`, "Motion":
  - Why: step height animates with pure CSS ([decision 11](../docs/integration/plan/decisions.md), [ui.md](../docs/integration/workflow/ui.md)).
  - What: narrow exception for `grid-template-rows` on content the user opened or moved to, with a reduced-motion fallback.
  - Review (docs-maintainer): approve. Narrow, CSS only, no JS measuring. Cost: it animates layout, so it must not spread to content that moves on its own.
  - Approvals: docs-maintainer ☑ · user ☑ (2026-12-23, decision 11; charter §9 user approval)

## 2026-12-23: System integration project

- Status: planning (documents only; the user reviews them)
- What: one SOA folder, one plain browser API, account, workflow engine, apps. Decisions of this project live in [docs/integration/plan/decisions.md](../docs/integration/plan/decisions.md), not here.
- Team-config edits planned there (motion rule exception, `dev-logging`, `server-data`, skills) still need the charter §9 approvals before editing.

## 2026-12-19: Remove legacy `client/js/`, rename for consistency, update config

- Status: approved (user approved the cleanup in chat; code changes by application-developer and component-developer)
- What: legacy runtime and `pluginCatalog.ts` gone. Event bus now `client/src/utils/event.ts`, log `client/src/utils/log.ts`. Skill `convert-ejs-to-vue` deleted (`.claude` and `.cursor`): the migration is finished. `client/src/utils/` replaces the `client/js/*` rows in folder ownership. Env `DEV_SERVER_HOST` / `DEV_SERVER_PORT` replace `WEBPACK_DEV_SERVER_*`. Lib export `scrollto` becomes `scrollTo` (breaking, noted in change-list).
- Why: dead code, mixed naming, stale rules. User: fix naming early.
- Files: `CLAUDE.md`, `.claude/rules/{dev-logging,global-css,project-standards,team-charter}.md`, `.claude/skills/{verify,design-to-component,add-ga-event,create-api,local-dev}/SKILL.md`, `.claude/skills/convert-ejs-to-vue/` (deleted), `.cursor/skills/convert-ejs-to-vue/` (deleted), `.claude/agents/{component-developer,api-specialist}.md`.
- Approvals: docs-maintainer ☑ · user ☑ · application-developer n/a (code author) · component-developer n/a (code author)

## 2026-12-12: Open-data sync skill, school id map, SOA off the default sync

- Status: approved (user approved the plan; application-developer work merged in aef3502)
- What: new skill `open-data-sync` for geo, school and POI sync. School sync default = NCES. SOA only with `--with-soa` (rating backfill). Id map `data/schools-idmap/<st>.csv` freezes `school_id`. New `scripts/schools-idmap.mjs` (`npm run schools:idmap`). CLAUDE.md gets a pointer line.
- Why: school sync needs VPN; no skill covers sync; NCES ids are not computable into the SOA 7-digit id.
- Files: `.claude/skills/open-data-sync/SKILL.md` (new), `CLAUDE.md` (pointer), `docs/open-data-sync.md` (new, product doc, not config), `scripts/schools-idmap.mjs` (code, aef3502).
- Approvals: docs-maintainer ☑ · user ☑ (plan) · application-developer ☑ (code in aef3502) · component-developer n/a

## YYYY-MM-DD: <title>

Entry format:

```
## 2026-12-11: Geo canvas feedback skills

- Status: approved (requested by the user)
- What: two skills. `geo-feedback-review` turns logged ratings into corrected records and flags false reports. `geo-vocab-evolve` runs the vocab training round loop on the corrected dataset.
- Why: user feedback from the admin dashboard must flow into test cases and a better parser each release.
- Files: `.claude/skills/geo-feedback-review/SKILL.md`, `.claude/skills/geo-vocab-evolve/SKILL.md`
- Approvals: user ☑
```

## 2026-12-12: Retro: POI docs drift, index gaps, frontend pitfalls

- Status: proposed (approvals pending: docs-maintainer + developer per change)
- Signals: 14 unmarked lessons; POI commit 8003b96 left `docs/api/poi.md` without the city route; two REQs missing from the requirement index; browser-only and scroll-lock pitfalls repeated (11-20, 11-24).
- Changes:
  - P1: `.claude/skills/doc-requirement/SKILL.md` part C.3: grep `server/routes/` for every new `/api` path and check it is in `docs/api/`. Approvers: docs-maintainer + application-developer. Lessons: 11-24 "no requirement first".
  - P2: `.claude/hooks/post-bash.mjs`: warn when a `notes/requirements/REQ-*.md` has no row in `notes/requirements/README.md`. Approvers: docs-maintainer + application-developer. Hook logic is a cheap check, no prose.
  - P3: `.claude/agents/component-developer.md`: add 2 pitfalls: browser-only checks go in `onMounted` (no SSR markup change); lock scroll on `html`, not `body`. Approvers: docs-maintainer + component-developer. Lessons: 11-24, 11-20.
  - P4 (code, not config): merge the 3 page-field whitelists in `server/utils/propertyPageState.ts` into one list. Owner: application-developer. Lesson 12-08. Not a rule change; no approval needed under §9.
- Rejected or deferred: none yet.
- Approvals: docs-maintainer ☐ · component-developer ☐ · application-developer ☐ · user ☐

## 2026-12-08 — Subagent model routing, no visual review, short replies (user)

- Status: approved (user override, charter §9).
- New charter §0, highest priority: haiku default (data, scripts, IO, mapping); sonnet for code, UI, tests, fixes; opus for research, algorithms, component design.
- No image/audio/video/website/simulator prechecks; user runs e2e.
- Replies to user: simple, short words.
- Files: `.claude/rules/team-charter.md`, `CLAUDE.md`.

## 2026-12-01 — Local geo data is frozen after one sync (user)

- Status: approved (user).
- The geoarea sync (`npm run sync:geo`) is one-time. Local geo data is fixed after it; no refresh routine, no re-fetch.
- Scope: state, city, county, zip and neighborhood. No geo lookup for addresses.
- `scripts/sync-geo.mjs` stays only as the record of how the ids were made.

## YYYY-MM-DD: <title>

- Status: proposed / approved / rejected / superseded
- What: …
- Why: …
- Files: …
- Approvals: docs-maintainer ☐ component-developer ☐ application-developer ☐ user ☐ (optional)

```

## 2026-12-01: Team-config edit: demo-site doc sync (DS-50)

- Status: approved and applied (Approved by user 2026-12-01)
- What (exact changes):
  1. `.claude/skills/local-dev/SKILL.md` line 23: `/`, `/document`: the document catalog -> `/`: Home; `/document`: document page. Add `/property/trends/tx/austin`: trends. (Supersedes the entry below.)
  2. `.claude/skills/create-api/SKILL.md`: drop the `GEOAREA_API_DOMAIN` / `geoareaApiDomain` base-URL example (line 18) and the `fetchFromGeoarea` counties example (line 102); use the property or school handler as the worked example. Description line 3: remove "Geoarea". Add: new service files may export fetch functions only (no router), as `api.soa.market.ts` and `api.soa.poi.ts` do.
  3. `.claude/skills/perf-audit/SKILL.md` line 15: pages to check -> `/`, `/property/tx/austin`, a detail page, `/property/trends/tx/austin` (`/document` stays optional).
  4. `CLAUDE.md`: no change needed unless approvers want one line under Mapping: "Geo is local (`getGeoData()`); no geoarea at runtime." Recommend: skip (budget).
- Why: geoarea runtime route removed (P4), `/` is Home (P1), trends page added (P2). Skills must match code.
- Files: `.claude/skills/local-dev/SKILL.md`, `.claude/skills/create-api/SKILL.md`, `.claude/skills/perf-audit/SKILL.md`
- Approvals: docs-maintainer ☑ (proposer) component-developer ☐ application-developer ☐ (one developer needed)

## 2026-12-01: Team-config edit: `local-dev` skill route list

- Status: proposed
- What: `.claude/skills/local-dev/SKILL.md` still says `/` is the document catalog. Change to: `/` = Home, `/document` = document page.
- Why: `/` became Home (DS-10); `/document` is the old catalog (DS-05). Skill must match code.
- Files: `.claude/skills/local-dev/SKILL.md`
- Approvals: docs-maintainer ☑ (proposer) component-developer ☐ application-developer ☐ (one developer needed)

## 2026-12-01: One shared `SOA_API_KEY` for all services

- Status: approved (user)
- What: all upstream services (REST) use the one `SOA_API_KEY`; no per-service keys.
- Why: simplest config (charter §1); matches reference implementation.
- Files: `server/config.ts`, `docs/soa-api.md`
- Approvals: user ☑

## 2026-12-01: P4 project: local geo data replaces geoarea at runtime

- Status: approved (user)
- What: local geo data (`getGeoData()`) is the only geo source at runtime. Upstream ids stored on local records by an offline script (`npm run sync:geo`). Server ends with no geoarea dependency. Tickets DS-60…DS-65.
- Why: fewer upstream calls, no outage risk, one geo model.
- Files: REQ §21; later `scripts/sync-geo.mjs`, `server/routes/api.soa.geoarea.ts`, `server/controllers/realestate.ts`, `docs/geo-data.md`
- Approvals: user ☑

## 2026-12-01: API rule: one instance by unique id; nearby by geo + filter

- Status: approved (user)
- What: one instance (one listing, one city) is fetched only by its unique id. "Nearby" is fetched by geo info + filter, never by an id. Nearby cities come from local geo data (`getNearbyCityLinks`, lat / lng + radius), not geoarea `nearbycities`.
- Why: ids stay an internal detail; nearby works for any geo type; fewer upstream calls.
- Files: `helpers/geo.ts`, `server/controllers/property.ts`, REQ §3, §21
- Approvals: user ☑

## 2026-12-01: Standard geo object for every address-bearing model

- Status: approved (user)
- What: every model with an address uses `{ type, state, city?, county?, zipcode?, neighborhood?, address?, id?, path? }` (`helpers/geo.ts`). `state` uppercase. Coordinates always `lat` / `lng`; `latitude` / `longitude` only when reading raw upstream fields.
- Why: one shape, one source of truth (`project-standards.md` simplicity).
- Files: `helpers/geo.ts`, `helpers/market.ts`, `helpers/property.ts`, `server/page/*`
- Approvals: user ☑

## 2026-12-01: Documentation rule: no brand names, hosts via env var names

- Status: approved (user)
- What: no brand, company or partner names in docs, code, comments, commits, env var names or file names; use neutral words ("reference site", "user service", "rates service"). No hosts, URLs or local paths: only env var names (`GEOAREA_API_DOMAIN`, `MARKETSTATISTICS_API_DOMAIN`, `AVM_API_DOMAIN`, `HOMEOWNER_GRPC_HOST`, `RATES_API_DOMAIN`, `GOOGLE_LOGIN_CLIENT_ID`, `REFERENCE_SITE_URL`, `REFERENCE_REPO_PATH`). Test fixtures stripped of brands, hosts, personal data. Proto loaded from `HOMEOWNER_PROTO_PATH` (recommended, no vendored file). Code-reviewer checks with a denylist kept outside the repo.
- Why: repo stays neutral and safe to share.
- Files: all docs and notes; REQ §20; AC6
- Approvals: user ☑

## 2026-12-01: Form UI rule: standard `.form` + `.input`

- Status: approved (user)
- What: every form input uses the standard input style: label outside (above) or placeholder only; no floating label. Reuse `_form.scss` / `_input.scss`; states `.input.has-error` / `.has-success`. `Textbox` is not used in these forms, so its §14.6 change is cut. DS-31 shrinks to `v-validation` rules `password` + `code` and Header optional `user`.
- Why: simpler, no new component (Occam); fixes `v-form` / `v-validation` binding issues.
- Files: REQ §19; `client/src/pages/*`, `directives/validation.ts`, `headerModel.ts` (later)
- Approvals: user ☑

## 2026-12-01: Layout choices §11 (REQ-20261201-demo-site)

- Status: approved (user; all 5 recommended options)
- What: (1) G2 `.flex.scroll-x` in `_flex.scss`. (2) S1 shared `.skeleton` replaces unused `_skeleton.scss`. (3) B1 + B2 grid fixes now (`.wrap-lg`, `.grid-xl-*`). (4) "More" loads after mount. (5) Trend chart = CSS bars, no `Chart` component.
- Why: reuse first, no new entity (charter §10).
- Files: `client/scss/_flex.scss`, `_skeleton.scss`, `_grid.scss`, `client/src/pages/Property.scss`, `base.scss`
- Approvals: user ☑

## 2026-12-01: Demo site epic design (REQ-20261201-demo-site)

- Status: approved (design, by the user); open sub-decisions below
- What: build Home, geo search, detail (P1), trends (P2), auth / account / leads / claim home / homeowner / raw tracking (P3) from existing components; 2 new REST services (market statistics, POI), user service REST, homeowner service over gRPC, rates service REST; one "more" call per page with CSS-reserved height; forms use the standard `.form` + `.input` style; no brand names, hosts or local paths in the repo (env var names only).
- Why: test the library's generality with the smallest set of new entities (Occam), aligned with the reference implementation's upstream contracts.
- Files: see REQ Design §8, §14.7, §15.4, §17.
- Layout §11 decided 2026-12-01 (user): `.flex.scroll-x` in `_flex.scss`; shared `.skeleton` replaces `_skeleton.scss`; `_grid.scss` breakpoint fixes (`.wrap-lg`, `.grid-xl-*`) now; "more" loads after mount; trend chart = CSS bars (no `Chart` component).
- Pending user decisions: P3 §14.9; new deps `@grpc/grpc-js`, `@grpc/proto-loader`, `google-auth-library` (§18.6); proto source via `HOMEOWNER_PROTO_PATH` (§20).
- Team-config edits planned (need docs-maintainer + one developer approval before editing): `CLAUDE.md`, skills `local-dev`, `perf-audit`, `add-ga-event` (bus namespace fix, DS-45).
- Approvals: user ☑ (design) docs-maintainer ☐ component-developer ☐ application-developer ☐

## 2026-11-24: Skills list model files in `dts.include`; Map types peer dependency

- Status: approved (requested by the user)
- What: the export steps in `convert-ejs-to-vue`, `design-to-component`, `release-lib` and `verify` say to list the component's `*Model.ts` and any helper its types import in `dts.include`, not only the `.vue` file. `package.json` declares `@types/google.maps` as an optional peer dependency (`mapStyles.d.ts` uses the global `google` namespace).
- Why: type-only imports are not in the Vite module graph, so a model missing from `dts.include` ships no `.d.ts` and `lib/index.d.ts` imports a missing file (all models were missing until 2026-11-24).
- Files: `.claude/skills/convert-ejs-to-vue/SKILL.md`, `.claude/skills/design-to-component/SKILL.md`, `.claude/skills/release-lib/SKILL.md`, `.claude/skills/verify/SKILL.md`, `package.json`, `notes/decisions.md`
- Approvals: user ☑

## 2026-11-21: Auto scan and fix at the end of every Claude turn

- Status: approved (requested by the user)
- What: `scripts/fix-files.mjs --changed` fixes every modified and untracked file (git), not only the one just edited. A Stop hook runs it, so edits made through Bash or other tools are fixed too. ESLint also gets `eslint-plugin-unused-imports` so unused imports are removed by `--fix`. Unfixable errors go back to Claude (exit 2).
- Why: the per-edit hook misses files changed outside Edit/Write (§1, §10).
- Files: `scripts/fix-files.mjs`, `.claude/hooks/fix-on-stop.mjs`, `.claude/settings.json`, `.eslintrc.cjs`, `package.json`, `notes/decisions.md`
- Approvals: user ☑

## 2026-11-21: One formatter for humans and AI, auto-fix on edit

- Status: approved (requested by the user)
- What: Prettier owns formatting, ESLint owns correctness (`eslint-config-prettier` removes the overlap). One script, `scripts/fix-files.mjs` (prettier then `eslint --fix`), is the single entry point. Claude runs it in a PostToolUse hook after every Edit/Write; people get it from `.githooks/pre-commit` on staged files (enable once: `git config core.hooksPath .githooks`). Add `.editorconfig`. Unfixable ESLint errors go back to Claude (exit 2).
- Why: same result whoever writes the code, no format debate in review (§1, §10).
- Files: `scripts/fix-files.mjs`, `.claude/hooks/fix-on-edit.mjs`, `.claude/settings.json`, `.githooks/pre-commit`, `.eslintrc.cjs`, `.editorconfig`, `package.json`, `.claude/rules/project-standards.md`, `CLAUDE.md`, `notes/decisions.md`
- Approvals: user ☑

## 2026-11-20: Retro skill, the team improves itself from notes

- Status: approved (requested by the user)
- What: add the `retro` skill. The docs-maintainer reviews `notes/` since the last retro, finds repeated lessons, review findings and deviations, and proposes the smallest change to a rule, skill, agent or hook (or removes a stale one). Each retro is logged here as a `Retro:` entry, which is also the cursor for the next one. Trigger: more than 10 unmarked lessons in `notes/lessons.md` (no `→ applied` / `→ kept`); the post-commit hook counts them. The user can also ask. Wire it into `docs-maintainer`, `doc-requirement` part C, `post-bash.mjs` and the CLAUDE.md change workflow.
- Why: lessons only help if they change how the team works; keep the config small and current.
- Files: `.claude/skills/retro/SKILL.md`, `.claude/hooks/post-bash.mjs`, `.claude/agents/docs-maintainer.md`, `.claude/skills/doc-requirement/SKILL.md`, `CLAUDE.md`, `notes/README.md`, `notes/lessons.md`, `notes/decisions.md`
- Approvals: user ☑

## 2026-11-20: Work on master, branch only for multi-agent tasks

- Status: approved (requested by the user)
- What: work directly on `master`. Branch only when a task needs many agents working together. When done, merge into `master` and delete the branch locally and on origin. Never use worktrees. A Jira URL still uses `conjee/{TICKET-ID}`.
- Why: no stale branches; simple and consistent (§1).
- Files: `CLAUDE.md`, `notes/decisions.md`
- Approvals: user ☑

## 2026-11-20: Charter §12, short answers and English-only repo

- Status: approved (requested by the user)
- What: add §12 to the charter; one-line pointer in every agent; translate the remaining Chinese (`docs/css-design-system.md`, one comment in `mapStyles.ts`).
- Why: one working style for the whole team; the codebase stays English.
- Files: `.claude/rules/team-charter.md`, `.claude/agents/*.md`, `docs/css-design-system.md`, `client/src/components/mapStyles.ts`
- Approvals: user ☑

## 2026-11-19: Remove EJS from the server

- Status: approved (requested by the user: "Yes, remove EJS")
- What: delete `server/ejs/` (all `.ejs` files, the `comp_theme` inline theme, `comp_article`), `toPage`, `staticHtml.ts`, the configs' `seo` hooks, the view engine and the `ejs` dependency. Move the header, footer, filter and links model builders to `server/page/`. Update the rules, skills and agents that named those paths. The `data-role` plugin runtime and `convert-ejs-to-vue` stay until the plugins are converted.
- Why: every HTML page is already Vue SSR with client-side routes; the EJS render path had no callers.
- Files: `CLAUDE.md`, `.claude/rules/global-css.md`, `.claude/rules/html-page-blueprint.md`, `.claude/rules/server-data.md`, `.claude/skills/perf-audit/SKILL.md`, `.claude/agents/application-developer.md`
- Approvals: user ☑

## 2026-11-19: /simplify cleanup of the team config

- Status: approved (the user ran /simplify, which applies the fixes)
- What: remove repeated text (the charter summary in CLAUDE.md, agent boilerplate, restated §2/§9/§10/§11, skill copies of `docs/component-conversion.md`), scope server-only rules by path, trim skill preloads, merge the two PostToolUse Bash hooks with a shared input helper, drop the hardcoded counts.
- Why: every rule in one place; less always-loaded context; fewer hook process spawns.
- Files: `CLAUDE.md`, `.claude/**`, `.cursor/rules/claude-canonical.mdc`, `docs/change-list.md`, `notes/**`
- Approvals: user ☑

## 2026-11-19: Charter §11, trackable and reproducible in dev

- Status: approved (requested by the user)
- What: add a charter principle: in dev, log every request step with a request id so issues are easy to track, reproduce and debug, building on `runWithSoaLogs` / `logStep` and `client/js/core/log.js`.
- Why: fast troubleshooting keeps delivery on time (§7).
- Files: `.claude/rules/team-charter.md`, `CLAUDE.md`, `.claude/agents/*-developer.md`, `.claude/agents/code-reviewer.md`, `.claude/skills/local-dev/SKILL.md`
- Approvals: user ☑

## 2026-11-19: Charter §10, reuse first

- Status: approved (requested by the user)
- What: add a charter principle: before implementing anything, ask what is needed and what already exists, then reuse, extend or follow an existing pattern before starting from zero.
- Why: maximum reuse keeps the codebase simple and consistent (§1).
- Files: `.claude/rules/team-charter.md`, `CLAUDE.md`, `.claude/agents/*-developer.md`, `.claude/agents/api-specialist.md`, `.claude/agents/code-reviewer.md`
- Approvals: user ☑

## 2026-11-19: Team charter, notes/ memory, config governance

- Status: approved (requested by the user)
- What: added `.claude/rules/team-charter.md` (9 principles); moved requirements to `notes/requirements/`; added the `notes/` memory files; added state-class and modern-CSS rules; gave each agent its principle; added the `guard-team-config` hook.
- Why: one shared set of principles for the whole team, long-term memory, and two-approval governance for team config.
- Files: `.claude/rules/*`, `.claude/agents/*`, `.claude/hooks/guard-team-config.mjs`, `.claude/settings.json`, `CLAUDE.md`, `notes/**`
- Approvals: user ☑

## 2026-11-19: Initial AI team setup

- Status: approved (by the user, who set it up directly)
- What: CLAUDE.md, `.claude/` with 6 agents, 13 skills, 7 rules, hooks and settings, and the `notes/` folder. `.cursor/` reduced to pointers.
- Why: one maintained source of guidance for every agent. It replaces the stale `.cursor/background.json`.
- Files: `CLAUDE.md`, `.claude/**`, `.cursor/**`, `notes/**`
- Approvals: user ☑
```

## 2026-12-13 GeoCanvas is a component that self-loads data

- What: geo canvas moved from `pages/GeoCanvas.vue` to `components/GeoCanvas.vue`; it emits `geoHit` / `geoChange` / `nodeClick` and never navigates.
- Why: reuse in `Property.vue` with route changes from events (next step).
- Exception to folder rule: the component calls `client/src/utils/*Cache` and `/api/geo|poi` itself (user request). Approved by the user.

## 2026-12-14 geo-vocab-evolve skill names the alias and travel config

- Status: approved (by the user)
- What: step 4 of `.claude/skills/geo-vocab-evolve/SKILL.md` lists `TRAVEL_CUES` and the place config in `data/comps/geoAliases.js` (`GEO_ALIASES`, `WORD_CODES`, `NAME_SHORT_FORMS`).
- Why: commit 0c48b8d moved these lists from TS into data; the skill must point fixes there.
- Files: `.claude/skills/geo-vocab-evolve/SKILL.md`
- Approvals: user ☑

## 2026-12-18 AST / light tree: skip

- Status: decided (eval numbers)
- What: no clause tree or per-chip scope. `npm run eval:geo`: 458 cases, tune failures = 0, exact 1.0. No scope failures to fix.
- Why: R7 builds a tree only if most failures are scope problems; there are none. Conflict `why` codes cover negation, compare, change of mind and contrast without a tree.
- Revisit: when the feedback loop shows scope failures.

## 2026-12-18 Incremental parsing: skip

- Status: decided (eval numbers)
- What: no incremental parser, no cache. Parse latency p50 about 0.55 ms, p95 about 1.78 ms (node, `eval:geo`), far below the 2000 ms debounce in `GeoCanvas.vue`.
- Why: R8 builds nothing when p95 is far below the debounce. Browser and NLP-worker timings are not measured yet; revisit if they show a high p95.

## 2026-12-18 geo-vocab-evolve / geo-feedback-review use the eval and the holdout rule

- Status: pending approval (docs-maintainer + one developer)
- What: `.claude/skills/geo-vocab-evolve/SKILL.md` runs `npm run eval:geo -- --compare` and reads only `npm run eval:geo -- --tune-failures`; `.claude/skills/geo-feedback-review/SKILL.md` says promoted cases join the eval and holdout cases are never used to tune.
- Why: the holdout score only means something if nobody tunes on it.
- Files: `.claude/skills/geo-vocab-evolve/SKILL.md`, `.claude/skills/geo-feedback-review/SKILL.md`
- Approvals: docs-maintainer ☐, developer ☐

## 2026-12-19 New skill `poi-enrich`

- Status: pending approval (docs-maintainer + one developer)
- What: new `.claude/skills/poi-enrich/SKILL.md`; pointer line in `.claude/skills/open-data-sync/SKILL.md`.
- Why: long-term enrichment job (REQ-20261219-poi-enrich) needs one repeatable loop.
- Files: `.claude/skills/poi-enrich/SKILL.md`, `.claude/skills/open-data-sync/SKILL.md`
- Approvals: user ☑ (asked for skill + scripts), docs-maintainer ☐, developer ☐

## 2026-12-20 Feedback loop: `feedback:open` list + sonnet fix loop

- Status: approved by the user (asked for it); docs-maintainer + developer to confirm
- What: new `npm run feedback:open` (`scripts/feedback-open.mjs`) lists unsolved bad reports; `geo-vocab-evolve` gets a short "Fix open reports" loop run by one sonnet subagent that adds cases + variants per fix; `geo-feedback-review` ends with `feedback:open` and allows a manual `reviewed.json` when there is no API key. `feedback:promote` marks each fixed bad report solved (`labels.jsonl`, `by: promote`).
- Why: a steady, cheap path from a user's bad vote to a tested parser fix.
- Files: `scripts/feedback-open.mjs`, `package.json`, `.claude/skills/geo-vocab-evolve/SKILL.md`, `.claude/skills/geo-feedback-review/SKILL.md`, `test/geoCanvas.feedbackOpen.test.js`
- Approvals: user ☑, docs-maintainer ☐, developer ☐

## 2026-12-20 Paraphrase mining for geo search

- Status: approved by the user (chose it over runtime LLM fallback and embeddings); docs-maintainer + developer to confirm
- What: a sonnet subagent writes rephrasings of real reports into `test/fixtures/geoParaphrases.json`; `npm run paraphrase:check` replays them on the full canvas path; failures join `feedback:open`; passing rows are tests and eval cases.
- Why: ~20 rated queries are too few to train a model; rephrasings find missing vocab at scale with no runtime cost.
- Files: `scripts/paraphrase-check.mjs`, `scripts/feedback-open.mjs`, `scripts/geo-eval.mjs`, `package.json`, `test/geoCanvas.paraphrase.test.js`, `test/geoCanvas.feedback.cases.test.js`, `.claude/skills/geo-vocab-evolve/SKILL.md`
- Approvals: user ☑, docs-maintainer ☐, developer ☐

## 2026-12-23 `dev-logging` rule names the new log file

- Status: approved by the user
- What: `runWithSoaLogs` and `logStep` moved to `server/utils/requestLog.ts` (SOA-04). The rule names the new path; nothing else changes.
- Why: the log is general, not part of the SOA client. The old path is gone.
- Files: `.claude/rules/dev-logging.md`
- Approvals: user ☑, docs-maintainer ☐, developer ☐

## 2026-12-23 Skills and agent name the `server/soa/` paths

- Status: approved by the user
- What: SOA config, client and calls live in `server/soa/` (SOA-05, SOA-06). The old paths are replaced; `create-api` now tells people to add calls there.
- Why: the old files moved. The old steps would put SOA code back outside the folder.
- Files: `.claude/skills/local-dev/SKILL.md`, `.claude/skills/create-api/SKILL.md`, `.claude/skills/api-investigation/SKILL.md`, `.claude/agents/api-specialist.md`
- Approvals: user ☑, docs-maintainer ☐, developer ☐
