# App: mortgage rate estimate

| Doc      | Build   | Owner                 | Depends on | Updated    |
| -------- | ------- | --------------------- | ---------- | ---------- |
| approved | blocked | application-developer | WF-09      | 2026-12-24 |

Second user of the workflow engine.

## Known

- Route: `GET /api/rates/get`. Adapter: `soa.rates`.
- Known upstream input: state and loan years.
- Rates change daily: show the date and "estimate". Cache on the server for a short time.
- Payment math is a pure function in `helpers/`, with unit tests.

## Built

- `GET /api/rates/get?state=TX&years=30` -> `{ rate, date }`. State: our state codes. Years: 15, 20 or 30. 30 calls a minute per address, `no-store`.
- Type `helpers/types/rates.ts`, route `server/routes/api.rates.ts`, adapter `server/soa/rates/api.ts`.

## Waits

- The adapter answers `unavailable`: rates service address, auth and a recorded answer (APP-04).
- Server cache, payment math, steps, UI.

## Decide at kickoff

All wait for the rates host (user, APP-04).

- [ ] Purchase, refinance, or both
- [ ] Questions to ask (price, down payment, credit range, zip)
- [ ] Legal text next to a rate, and its owner
- [ ] Does the result lead to a lead form? To which partner?

## Tasks

| Task   | Do                                                  | Check                         |
| ------ | --------------------------------------------------- | ----------------------------- |
| APP-04 | Verify the rates service. Write `docs/api/rates.md` | Real answers recorded         |
| APP-05 | Adapter, route, JSON, steps, payment math           | Math tests; workflow criteria |
