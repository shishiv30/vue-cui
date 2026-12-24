# SOA isolation: requirement

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | doing | application-developer | —          | 2026-12-23 |

Status values: [../README.md](../README.md). Tasks: SOA-* in [roadmap](../plan/roadmap.md).

## Goal

To connect another company's SOA, we edit **one folder**: `server/soa/`. Nothing else changes.

## Rules (user)

- **R1 One folder.** Everything that knows the SOA lives in `server/soa/`: hosts, keys, timeouts, headers, paths, field names, enums, error codes, vendor ids, mapping, fixtures.
- **R2 Our words outside.** Outside the folder, code uses only our names. The upstream may say `authentication`, `verificationOfProfile` or `securityEntry`. We say `login`.
- **R3 One browser API.** The browser calls only our Node API ([api/principles.md](../api/principles.md)). It never depends on an upstream name, host, id format or error text. The debug `logs` field is the one place they may appear.
- **R4 One pattern.** Every upstream service has the same file layout and the same call function.

## In scope

Every upstream service the server calls: listing, market, boundary, user, lead, home value, homeowner, rates, and workflow storage if the SOA offers it.

## Not SOA (stays outside)

- Third-party platforms: Google sign-in, analytics, feature flags, maps. See [platform/providers.md](../platform/providers.md).
- Our own local data: geo CSVs, school packs, POI service, local boundary files.
- Offline scripts that build local data. If one calls an SOA host, it reads the host through `server/soa/config.ts`.

## Acceptance

- [ ] AC1 No SOA env name, header name, upstream path or upstream enum outside `server/soa/`. An automated test proves it.
- [ ] AC2 Code outside imports only `server/soa/index.ts`.
- [ ] AC3 A stub SOA with other field names runs the app by changing only `server/soa/`.
- [ ] AC4 Listing search, detail, market and boundary pages give the same output before and after the move.
- [x] AC5 Curls in the `logs` field never show a key, token, password or personal data.
