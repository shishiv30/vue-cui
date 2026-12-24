# App: home valuation

| Doc    | Build | Owner                 | Depends on                   | Updated    |
| ------ | ----- | --------------------- | ---------------------------- | ---------- |
| review | todo  | application-developer | source project from the user | 2026-12-24 |

First real user of the workflow engine. The earlier requirement had this page out of scope; this project brings it in.

## Changed by the user (2026-12-24)

Paused until the user introduces the source project. The rest of this page is the older plan.

- `permitAvm` is an internal SOA field: the SOA gives no estimate for that home. It does not limit our own calculator.
- The estimate is our own, computed in the browser by pure functions from another project.
- Input: the target home's details, set by the user, and the nearby homes the user picks to compare.
- It shows only after that input, never by default on a listing.
- `GET /api/value/get` (built) is then not needed. Decide on removing it when the calculator starts.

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
