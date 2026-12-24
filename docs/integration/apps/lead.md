# App: lead

| Doc      | Build | Owner                 | Depends on     | Updated    |
| -------- | ----- | --------------------- | -------------- | ---------- |
| approved | todo  | application-developer | API-02, ACC-01 | 2026-12-23 |

Takes over DS-42. One lead form, used on the listing page and as a workflow step.

## Known

- Route: `POST /api/lead/send`. Adapter: `soa.lead.send` in `server/soa/lead/`.
- Our `type` is a plain word (`contact`, `tour`, `valuation`). `lead/enums.ts` turns it into the upstream number.
- The server adds landing page, time zone and listing fields. The browser does not send them.
- Consent is required, unchecked by default, and stored with text version and time. Text lives in `data/comps/lead.js`.
- Signed-in users see their name and email filled in.
- A sent lead is never undone by Back and never sent twice.

## Third-party lead partners

If a partner receives leads directly, it gets its own file behind the same `soa.lead.send`. The page does not know who receives the lead.

## Decide at kickoff

- [ ] Lead types and which partner gets which
- [ ] Consent text and its owner
- [ ] Required fields for each type
- [ ] What the user sees after sending

## Tasks

| Task   | Do                   | Check                                                                             |
| ------ | -------------------- | --------------------------------------------------------------------------------- |
| APP-01 | Adapter, route, form | No consent -> 400; a repeat with the same key sends once; no private data in logs |
