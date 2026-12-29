# Folder ownership

What each top-level area may contain. Normative coding rules: [`.claude/rules/project-standards.md`](../.claude/rules/project-standards.md). Map catalog: [README.md](README.md).

| Folder                                | Owns                                                                                                                                  | Must not contain                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `client/src/utils/`                   | Browser-only utilities (event bus, log, caches, fetchJson)                                                                            | Page or API logic                                                      |
| `client/src/`                         | Vue 3 app (router, store, SSR entry, components)                                                                                      | One-off UI widgets in pages                                            |
| `helpers/`                            | Pure transforms / shared contracts (geo, search links and filter formats, workflow, track events, result shape, article, url, routes) | Express handlers, seed payloads                                        |
| `helpers/routes/`                     | Shared route manifests (e.g. `propertySpaRoutes.ts`)                                                                                  | HTTP handlers                                                          |
| `data/`                               | Seed/mock/default payloads only                                                                                                       | Mapping logic                                                          |
| `server/routes/`                      | HTTP registration + thin adapters                                                                                                     | Listing field mapping (`server/soa/`, `helpers/`), seed data (`data/`) |
| `server/utils/`, `server/middleware/` | Server-side lookups, stores, logging, guard, session                                                                                  | Route registration                                                     |
| `server/soa/`                         | All SOA hosts, calls and upstream words; entry `index.ts`                                                                             | Imports from controllers, pages or client                              |
| `server/controllers/`                 | `beforeGet` / `get` / `preload` page configs                                                                                          | Raw SOA field parsing (use helpers)                                    |
| `server/page/`                        | Page models for Vue SSR (header, footer, filter, links, sitemap)                                                                      | SOA parsing                                                            |
| `docs/`                               | Narrative maps                                                                                                                        | Executable logic                                                       |

When unsure: transforms → `helpers/`; seed shapes → `data/`; HTTP → `server/routes/`; page data assembly → `server/controllers/`; interactive UI → `client/src/components/`.
