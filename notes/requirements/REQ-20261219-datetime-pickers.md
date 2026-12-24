# REQ-20261219-datetime-pickers: Vue date, time and datetime pickers

| Field        | Value                                                           |
| ------------ | --------------------------------------------------------------- |
| Status       | in-progress                                                     |
| Owner (dev)  | component-developer                                             |
| Requested by | the user                                                        |
| Branch / PR  | —                                                               |
| Release      | —                                                               |
| Related docs | `docs/change-list.md`, `docs/css-design-system.md`, `CLAUDE.md` |

## Why

The legacy `_datetimepicker.js` plugin was deleted with `client/js/`. No Vue replacement exists. The user wants our own build, not a third-party picker.

## Scope

- In: `DatePicker`, `TimePicker`, `DateTimePicker` Vue components, models, mocks, stories, lib exports.
- Out: third-party picker libs; range pickers (later).

## Requirements

- [ ] R1 Reuse first (charter §10): `helpers/datetime.ts` (`stringToDate`, `dateToString`, `timeToString`) for parse and format.
- [ ] R2 Single `model` prop, `<name>Model.ts` with commented fields, `<name>Mock`.
- [ ] R3 States as CSS classes in `client/scss/` (no CSS in `.vue`), tokens only.
- [ ] R4 SSR-safe, keyboard accessible, mobile-first.
- [ ] R5 Behavior events as `change` / `changed` on the one bus (`emitPhase`).
- [ ] R6 Story per component; export from `client/src/lib/index.ts` and `dts.include` in `vite.lib.config.ts`.
- [ ] R7 Unit test for the model (min / max, step, parse errors).

## Acceptance criteria

- [ ] AC1 `npm test`, `npm run build:vite`, `npm run build:lib` pass.
- [ ] AC2 `rg "_datetimepicker|data-role"` finds nothing in `client/`.

For human verification:

- [ ] Look, touch and keyboard behavior on mobile and desktop.

## Design and decisions

- New component family; needs a design proposal from `ui-ux-designer` first. Version impact: minor (new exports).

## Needs developer input

- [ ] → component-developer: one component with a `mode` field (date / time / datetime), or three? Recommend one.

## Changelog

- 2026-12-19: created (docs-maintainer)
