# Client Architecture

The client is the Vue 3 app in `client/src/`, server-rendered through `entry-server.ts` and hydrated by `main.ts` (the one Vite entry). The old `data-role` plugin runtime (`client/js/`) was removed. History: [client-js-lifecycle.md](client-js-lifecycle.md) (Historical).

## Layout

| Path                      | Holds                                                                |
| ------------------------- | -------------------------------------------------------------------- |
| `client/src/pages/`       | Pages, routed in `client/src/router.ts`                              |
| `client/src/components/`  | Components, `<name>Model.ts`, stories                                |
| `client/src/directives/`  | `v-modal`, `v-dialog`, `v-scroll-to`, `v-collapse`, `v-tooltip`, ... |
| `client/src/lib/index.ts` | Public npm exports                                                   |
| `client/src/utils/`       | Browser-only utilities (below)                                       |
| `client/scss/`            | One global stylesheet, `index.scss`                                  |

## Utilities (`client/src/utils/`)

| File                                                                               | Use                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `event.ts`                                                                         | The ONE event bus: `on`, `off`, `emit`. Use it through `emit` / `emitPhase` (`components/emitPhase.ts`).                                                                                              |
| `log.ts`                                                                           | Dev-only `logInfo`, `logError` (no-op in production).                                                                                                                                                 |
| `fetchJson.ts`                                                                     | `getJson`: shared JSON fetch for the caches.                                                                                                                                                          |
| `statePackCache.ts`                                                                | Generic per-state pack cache (options object). `geoCache.ts`, `poiCache.ts`, `schoolCache.ts` build on it.                                                                                            |
| `stateBoundary.ts`                                                                 | Browser cache for state polygons. `searchStateByPoint(lat, lng)` answers which state a point is in. The pure logic is in `helpers/stateBoundary.ts` (`buildStateIndex`, `searchIndexedStateByPoint`). |
| `userLocation.ts`, `storage.ts`, `translate.ts`, `clientData.ts`, `adminSocket.ts` | Location sync, storage, i18n, bootstrap data, admin socket.                                                                                                                                           |

Shared pure helpers (also used by the server) live in `helpers/`: `format.ts` (`formatNumber`, `formatSqft`, `formatShortNumber`, `formatTrim`), `validate.ts` (`isEmail`, `isPhoneNumber`, `isZipcode`, `isPrice`), `time.ts` (`SECOND_MS` ... `WEEK_MS`), `geo.ts` (`KM_PER_MILE`, `metersBetween`, `milesBetween`), `polyline.ts`.

## Service worker

`sw.js` (repo root) is bundled by esbuild and `workbox-build` `injectManifest` in `vite.config.ts` (`copyStatic`, client build). `client/src/main.ts` registers it in production only.

## `list-dict` (key/value grid)

Property facts render in `client/src/components/DetailBodyFacts.vue` as a responsive grid: `repeat(auto-fill, minmax(calc(var(--list-dict-item-width) - var(--g2) * 2), 1fr))`, default `--list-dict-item-width: 320px`.

## CSS and Theme System

Token names, `:root` vs `body` alias rules, and the token audit live in **[`docs/css-design-system.md`](docs/css-design-system.md)**.

### SCSS organization

- Entry: `client/scss/index.scss`
- Aggregation: `client/scss/base.scss` with `@forward` modules.
- Component-level partials: `_button.scss`, `_modal.scss`, `_header.scss`, etc.

### Theme model

- Core visual tokens are CSS custom properties.
- Base theme defaults live in SCSS.
- Dark mode behavior is controlled with theme variable overrides.

## Practical Guidelines

- Reuse `client/src/utils/` and `helpers/` before writing new utilities.
- Treat class names as state contracts between Vue and SCSS (`global-css.md`).
- Clean up listeners and timers on unmount.
- Keep docs in sync when a util or directive changes.
