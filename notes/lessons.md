# Lessons

Newest first. One or two lines each, with a link to the source. The `retro` skill marks each lesson `→ applied: <file>` or `→ kept`. More than 10 unmarked lessons: a retro is due.

- 2026-12-08: SOA `GET /listings/nearbysearch/v2` needs `size`; without it → 400 (the cause of the school-id search failure). Source: [REQ-20261208-school-search](requirements/REQ-20261208-school-search.md). → kept
- 2026-12-08: A school's `boundaryId` is the geo-boundary key (`data.boundaryKey`). Charter and private schools have none: use a lat/lng box search instead. → kept
- 2026-12-08: Urban Institute Education Data API answers 403 without a `User-Agent` header. Set one in `scripts/sync-schools.mjs`. → kept
- 2026-12-08: `server/utils/propertyPageState.ts` whitelists page fields in 3 places; a new field (`poi`) is dropped silently unless added in all three. → kept
- 2026-12-08: NCES CCD has no magnet flag, so `mode = magnet` is never set from it. Charter comes from CCD; private only from SOA. → kept
- 2026-12-08: A new SOA school type (CHARTER) needs a full `sync:schools` rerun before ids and ratings appear. Source: [docs/api/school.md](../docs/api/school.md). → kept

- 2026-11-24: The icon font is FA 4.7 (`fonticon`, `$icon-*` in `client/scss/_var.icon.scss`) and lacks newer brands (X, Threads, TikTok, AI tools…). Don't fake them: the user chose label-only items for those (`text-only` in `Sharelink.vue`). Source: [REQ-20261124-sharelink-platforms](requirements/REQ-20261124-sharelink-platforms.md). → kept (proposal P1 pending)
- 2026-11-24: Two changes in a row (86ef412, d76cda5) shipped with no requirement first; both written after the fact. Start each non-trivial change with `doc-requirement` part A. Source: [REQ-20261124-sharelink-platforms](requirements/REQ-20261124-sharelink-platforms.md). → kept (proposal P1 pending)
- 2026-11-24: Browser-only checks (`navigator.share`, `matchMedia`, `localStorage`) must not change SSR markup. Render the base list, then add the extra item in `onMounted` (as `Sharelink.vue` does), or hydration mismatches. Source: [REQ-20261124-dead-data-role-hooks](requirements/REQ-20261124-dead-data-role-hooks.md). → kept (proposal P3 pending)
- 2026-11-20: The Vue app does not load the legacy `client/js` runtime. A Vue component that still relies on a `data-role` plugin silently does nothing (the Header search had no suggestions). Replace the hook with a directive or component. Source: [REQ-20261120-autocomplete-directive](requirements/REQ-20261120-autocomplete-directive.md). → kept
- 2026-11-20: `html` is the scrolling element in this app, so `overflow: hidden` on `body` does not lock page scroll. Lock on `html` (as `html.autocomplete-open` in `client/scss/_autocomplete.scss` does). → kept (proposal P3 pending)
- 2026-11-20: `dts.include` applies to directives too. Only `client/src/directives/autocomplete.ts` is listed; `collapse`, `lazyload`, `tab` and `tooltip` are exported but ship no `.d.ts` (open row in `docs/change-list.md`). List the directive whenever you export it or its types. → applied: `vite.lib.config.ts` (2026-11-24, all exported directives listed)
- 2026-11-19: `vite.lib.config.ts` `dts.include` is a hand-kept list. A component exported from `client/src/lib/index.ts` but missing from that list (as `Map.vue` is) ships with no types. Check both whenever you export a component. → applied: `vite.lib.config.ts` (2026-11-24, all components, models and helpers listed; `tsconfig.lib.json` include widened to folders)
- 2026-11-19: Some `prefers-reduced-motion` fallbacks in `client/scss/_article.scss` are commented out. Don't copy that pattern. → kept
- Geo vocab training (20 rounds): config-first fixes (vocab words → cue tables → extract.ts); a raw money word can be spell-corrected to a place, so money words belong in STOP_WORDS. → kept
- 2026-12-12: SOA school API splits some cities into several city ids (Austin: 56860 and 61347); `uscities.csv` has one. A city-only school sync misses schools (Elsa England El, rating 9). `sync:schools` now also fetches zips of unmatched CCD schools; use the prod school API. → kept
