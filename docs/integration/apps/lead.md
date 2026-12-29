# App: lead

| Doc      | Build | Owner                 | Depends on     | Updated    |
| -------- | ----- | --------------------- | -------------- | ---------- |
| approved | todo  | application-developer | API-02, ACC-01 | 2026-12-23 |

Takes over DS-42. One lead form, used on the listing page and as a workflow step.

## Known

- Route: `POST /api/lead/send`. Adapter: `soa.lead.send` in `server/soa/lead/`.
- Our `type` is a plain word (`contact`, `tour`, `valuation`). `lead/enums.ts` turns it into the upstream number.
- The server adds landing page, time zone and listing fields. The browser does not send them.
- Consent is given by sending; the text, under the button, lives in `data/comps/lead.js`.
- Signed-in users see their name and email filled in.
- A sent lead is never undone by Back and never sent twice.

## Built (server)

Built, not tested against the real service ([docs/api/user.md](../../api/user.md)).

- `POST /api/lead/send` with `{ type, name, email, phone, propertyId?, geoPath?, key }`; `type`: `contact` or `tour`. 5 a minute per address.
- The server splits the name, finds the zipcode (the listing, else the nearest zip of the place; none = `invalid_input`, `no_zipcode`), and adds landing page, button text and consent.
- Words: `data/comps/lead.js`. The consent text there is a **placeholder** to replace (while `textVersion` ends in `-placeholder`, production answers `unavailable`); the UI shows the same file's text.
- The same `key` sends once per session; a failed send may be retried.
- No consent checkbox (user decision 29).

## Third-party lead partners

If a partner receives leads directly, it gets its own file behind the same `soa.lead.send`. The page does not know who receives the lead.

## Decide at kickoff

- [x] Lead types: `contact` and `tour`, as built
- [ ] Which partner gets which. Waits for the partner list (user)
- [ ] Consent text and its owner. Waits for the user; production refuses to send while it is a placeholder
- [x] Required fields: name, email and phone for both types (decision 29)
- [x] After sending the user sees "Request sent. An agent will contact you.", as built

## Tasks

| Task   | Do                   | Check                                                          |
| ------ | -------------------- | -------------------------------------------------------------- |
| APP-01 | Adapter, route, form | A repeat with the same key sends once; no private data in logs |
