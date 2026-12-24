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

## Decide at kickoff

- [ ] Purchase, refinance, or both
- [ ] Questions to ask (price, down payment, credit range, zip)
- [ ] Legal text next to a rate, and its owner
- [ ] Does the result lead to a lead form? To which partner?

## Tasks

| Task   | Do                                                  | Check                         |
| ------ | --------------------------------------------------- | ----------------------------- |
| APP-04 | Verify the rates service. Write `docs/api/rates.md` | Real answers recorded         |
| APP-05 | Adapter, route, JSON, steps, payment math           | Math tests; workflow criteria |
