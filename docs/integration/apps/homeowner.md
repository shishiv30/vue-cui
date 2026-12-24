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

## Decide at kickoff

- [ ] Approve the two gRPC packages, or drop this app
- [ ] Is claiming a workflow or a single confirm?
- [ ] Which loan fields may be edited

## Tasks

| Task   | Do                   | Check                                                   |
| ------ | -------------------- | ------------------------------------------------------- |
| APP-06 | Adapter over gRPC    | Stub server test: success, timeout, error               |
| APP-07 | Claim and owner page | 401 when signed out; missing loan shows "not available" |
