# server/routes/

**Purpose:** HTTP registration and thin adapters. Mount order matters (specific before catch-all).

**Put here:** Express routers, request param wiring into controllers, thin SOA proxy handlers.

**Files:** `api.ts` (app JSON), `api.soa.ts` (+ `property`, `school` routers), `sitemap.ts`. `api.soa.market.ts`, `api.soa.poi.ts`: fetch functions only, no router. No geoarea route: geo is local ([geo-data.md](../../docs/geo-data.md)).

**Do not put here:** Listing field mapping (`helpers/`), seed data (`data/`).

**Canonical docs:** [docs/routes-reference.md](../../docs/routes-reference.md), [docs/server.md](../../docs/server.md), [docs/folder-ownership.md](../../docs/folder-ownership.md).
