# REQ: Map coord search + boundary lock

Status: built, human check pending (commit f771f15)
Source: review of 91f5968 (map coord search)

## Goal

Map search driven by viewport (ne/sw/zoom). Boundary can be enabled/disabled and locked.

## Map component

- Emit `zoomed(zoom)` and `moved({center, ne, sw})` on user moves only. Resize event: out of scope.
- Fit only on a new search (`fitKey` change). Priority: boundary, else pins.
- Pure helper `pointInBounds(point, box)`; box = min/max lat/lng of boundary rings.

## Property map page

- Zoom / move / boundary toggle → route change → new search → refresh pins.
- New search = geo info changed, or school-area search. Drop old boundary, fetch new; missing → empty.
- Toggle button `[icon-lock|icon-unlock] Enable|Disable`, shown only when a boundary exists. Default unlocked.
  - Unlocked: label = map center inside boundary box.
  - Locked: label kept.
  - Enabled → `/{geoPath}?ne&sw&zoom`. Disabled → `/property/search?ne&sw&zoom`. Coords always follow the map.
  - Disable: remember last geo path. Enable: restore it, keep coords.
  - Lock→unlock: recheck label now. Unlock→lock: no change.
  - Clicks: locked → unlocked; unlocked+enabled → locked+disabled; unlocked+disabled → locked+disabled.
- Tip: enabled + 0 results → tooltip on button: "Disable boundary to show results in current map".

## Acceptance

- [ ] Map emits `zoomed` / `moved`; no emit on programmatic fit/pan.
- [ ] Fit runs only on new search.
- [ ] Button hidden without boundary; states and URLs as above.
- [ ] Tip shows when enabled with no results.
- [ ] Tests, lint, build:vite, build:lib pass. User runs e2e.
