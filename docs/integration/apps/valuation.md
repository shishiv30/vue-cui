# App: home valuation

| Doc      | Build | Owner                 | Depends on    | Updated    |
| -------- | ----- | --------------------- | ------------- | ---------- |
| approved | todo  | application-developer | WF-09, APP-01 | 2026-12-23 |

First real user of the workflow engine. The earlier requirement had this page out of scope; this project brings it in.

## Known

- Route: `GET /api/value/get`. Adapter: `soa.value`.
- Show "estimate", the range and the date, never only one number.
- The upstream can forbid showing a value (`permitAvm`). The adapter turns that into "no value"; the page shows the empty state.
- Address to `propertyId`: our existing listing search with the address.

## Candidate steps

| Option       | Steps                                                                             |
| ------------ | --------------------------------------------------------------------------------- |
| Outside plan | type, address, details, contact, result                                           |
| Our designer | address, confirm the details we found, result; contact is offered with the result |

The demo (WF-09) uses mock data and sample steps, so this choice does not block the engine.

## Decide at kickoff (user, 2026-12-23: business details later)

- [ ] Is contact information required before the result? Not required (designer's advice) / range free, full report needs contact / required
- [ ] Address first, or type first
- [ ] Which details to ask when we know nothing about the home
- [ ] Text when no estimate exists
- [ ] May we show a value when the upstream says no? Default: no. In the current data the upstream says no for all 126 listings checked, so the page is always empty

## Tasks

| Task   | Do                                                                       | Check                                 |
| ------ | ------------------------------------------------------------------------ | ------------------------------------- |
| APP-02 | Verify the value service. Written: [home-value](../../api/home-value.md) | Real answers recorded                 |
| APP-03 | Adapter, route (built). JSON, steps: after kickoff and APP-01            | Workflow criteria pass with real data |
