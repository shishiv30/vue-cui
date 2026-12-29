# App: claim home and owner page

| Doc      | Build | Owner                 | Depends on     | Updated    |
| -------- | ----- | --------------------- | -------------- | ---------- |
| approved | todo  | application-developer | ACC-09, APP-02 | 2026-12-23 |

Takes over DS-43 and DS-44. Details: [REQ-20261201-demo-site §15, §18.3](../../../notes/requirements/REQ-20261201-demo-site.md).

## Known

- The upstream is gRPC, not REST. `server/soa/homeowner/` hides that; callers see the same `Result`.
- Needs packages `@grpc/grpc-js` and `@grpc/proto-loader`. Approval still open.
- The proto file path comes from `HOMEOWNER_PROTO_PATH`.
- A claim is not proof of ownership. The page only displays data and says so.
- Login required. `private, no-store`.

## Built

- `GET /api/home/list`, `POST /api/home/claim`, `remove`, `save`; all answer `{ homes }`.
- Home: `propertyId`, `address`, `value { value, low, high, date }`, `equity`, `loans [{ id, balance, rate, years, startDate, monthlyPayment }]`. All but `propertyId` and the `loans` list may be `null` (`helpers/types/home.ts`).
- Signed in only; the user id is the session's. `private, no-store`. Each `POST`: origin check and 30 a minute per address; `list` has the same limit.
- `save` replaces the loans: at most 5, any field may be left out or `null`, unknown fields refused.
- Route `server/routes/api.home.ts`, adapter `server/soa/homeowner/api.ts`.

## Waits

- The adapter answers `unavailable` until gRPC exists (APP-06).
- UI (APP-07). No login sets a session user yet, so live calls answer `login_required`.

## Decide at kickoff

- [ ] Approve the two gRPC packages, or drop this app. Waits for the start of APP-06 (user: gRPC later)
- [ ] Is claiming a workflow or a single confirm? Waits for APP-07
- [x] Loan fields that may be edited: balance, rate, years, start date, monthly payment, as built

## Tasks

| Task   | Do                   | Check                                                   |
| ------ | -------------------- | ------------------------------------------------------- |
| APP-06 | Adapter over gRPC    | Stub server test: success, timeout, error               |
| APP-07 | Claim and owner page | 401 when signed out; missing loan shows "not available" |
