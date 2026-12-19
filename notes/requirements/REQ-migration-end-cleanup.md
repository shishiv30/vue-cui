# REQ-migration-end-cleanup: Remove EJS and the legacy plugin runtime

| Field | Value |
| --- | --- |
| Status | docs-updated (closed 2026-12-19) |
| Owner (dev) | component-developer + application-developer |
| Requested by | the user |
| Related docs | `CLAUDE.md`, `docs/folder-ownership.md`, `docs/component-conversion.md`, `docs/change-list.md` |

## Why

The EJS templates, the `data-role` plugins and the conversion tooling exist only for the migration. Once it is done, they are dead weight.

## Steps

Run this only when the migration is finished. Do it as one change on a `chore/remove-ejs` branch, with the `verify` skill at the end.

**Precondition:** every entry in `client/src/components/pluginCatalog.ts` has status `vue`. In addition, `grep -rl "\.ejs" server` finds no page render outside the HTML shell.

1. **Move what Vue still uses out of the legacy runtime first.** Vue code imports from `client/js/core/`: `emitPhase.ts`, `Slider.vue`, `Player.vue`, `GroupDropdown.vue`, `Result.vue`, `ValueSlider.vue`, `sliderScale.ts`, and the `collapse`, `tooltip` and `validation` directives. Move the event bus (`event.js`) and the other utilities they use into `client/src/` as TypeScript, and update the imports. Do not delete the bus.
2. **Remove the legacy client runtime:**
   - `client/js/plugins/`
   - the rest of `client/js/core/`, including `renderEjs.js`
   - `client/js/index.js`
   - ~~the `data-role` boot in `client/pages/*`~~ ✅ removed 2026-11-21
3. **Remove EJS from the server:** ✅ done 2026-11-19 (`chore/remove-ejs`). The model builders moved to `server/page/`; the HTML shell is `client/src/index.html`.
   - the `server/ejs/comp_*.ejs` and `comp_*.ts` files
   - `helpers/ejs-client-loader.ts` and `helpers/ejsRenderContext.ts`
   - the EJS paths in `server/controllers/` (`configBase.ts`, `index.ts`, `page.ts`, the `sitemap*` controllers) and `server/page/sitemapUi.ts`
   - the `ejs` dependency in `package.json`
   - Also decide whether the HTML shell (`html_above.ejs` / `html_below.ejs`) moves into the Vue SSR template.
4. **Remove the tests for deleted code:** `test/ejsClientRender.test.js`, `test/ejsRenderContext.test.js`, `test/test-dialog-plugin.js`, the EJS cases in `basecontroller.config.test.js`, and the matching parts of `npm test`.
5. **Remove the migration tooling:**
   - `pluginCatalog.ts`
   - `.claude/skills/convert-ejs-to-vue/` and `.cursor/skills/convert-ejs-to-vue/`
   - `docs/component-conversion.md` (keep its component-design content in the component design doc)
   - every mention of conversion in `CLAUDE.md`, the `component-developer` agent, `code-reviewer` and `storybook-docs`
6. **Clean up folders:** ✅ done 2026-11-21. `client/pages/`, `client/components/*.html`, `client/pages.config.js`, `server/routes/default.ts`, the Vite `includeHtml` plugin and `BaseController.dist` removed; nothing served them. Vue twins: `Document.vue`, `Layout.vue`.
7. **Final check:** `rg -i "ejs|data-role|pluginCatalog|convert-ejs"` returns nothing outside `docs/archive/` and this list. Run `npm test`, `npm run build:vite` and `npm run build:lib`, and confirm the app still runs. Then mark this row done.

## Changelog

- 2026-11-19: created; moved here from `docs/change-list.md` (docs-maintainer)
- 2026-11-19: step 3 done. `server/ejs/`, `toPage`, `staticHtml.ts`, the `seo` hooks, the unused inline theme and the `ejs` dependency removed (application-developer)
- 2026-11-21: step 6 done; legacy HTML pages removed (application-developer)
- 2026-12-19: closed. `client/js/` (core, plugins, index, convert) deleted; the event bus moved to `client/src/utils/event.ts`, log to `client/src/utils/log.ts`, format and validate to `helpers/`. `pluginCatalog.ts` + story, `test/test-dialog-plugin.js` and the `convert-ejs-to-vue` skill (`.claude` and `.cursor`) deleted. `docs/component-conversion.md` kept, marked Historical, because `storybook-docs` still uses its Storybook conventions. The date and time picker plugin gap is tracked in [REQ-20261219-datetime-pickers](REQ-20261219-datetime-pickers.md). (docs-maintainer, user-approved)
