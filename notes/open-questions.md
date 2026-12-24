# Open questions

Newest first. Each question is yes/no or lists options, with the recommendation first. Move it to "Answered" once it's settled, and note the answer.

Entry format: `- [ ] YYYY-MM-DD, to <who>, from <who>: <question>? A (recommended) / B. Context: <link>`

## Open

- [ ] 2026-12-21, to user, from main: what should "Elsa Elementary School" (a partial school name) find? Schools whose name has those words (recommended) / ask the user to choose. Context: [geo-canvas-feedback-review](research/geo-canvas-feedback-review.md).
- [ ] 2026-12-12, to user, from docs-maintainer: rating and review count after SOA is removed from the default school sync? Keep last SOA values frozen, refresh only with `--with-soa` (recommended) / drop ratings / name another source. Context: [REQ-20261212-open-data-sync](requirements/REQ-20261212-open-data-sync.md), [docs/open-data-sync.md](../docs/open-data-sync.md)
- [ ] 2026-12-12, to user, from docs-maintainer: sync cadence for schools and POI? Manual per upstream release (recommended) / scheduled job. Context: [docs/open-data-sync.md](../docs/open-data-sync.md) section 3

- [ ] 2026-12-08, to component-developer, from docs-maintainer: share one pack cache (IndexedDB manifest/pack/sync) between `geoCache.ts` and `schoolCache.ts`? Yes, extract when a third pack appears (recommended) / now. Context: duplication, [REQ-20261208-school-search](requirements/REQ-20261208-school-search.md)
- [ ] 2026-12-08, to user, from docs-maintainer: source for magnet schools (CCD has none)? Skip, leave `magnet` unused (recommended) / name a source. Context: docs/api/school.md
- [ ] 2026-12-08, to user, from docs-maintainer: rerun full `sync:schools` (VPN) for charter ids and SOA names? Yes, soon (recommended) / later. Context: docs/api/school.md
- [ ] 2026-12-08, to application-developer, from docs-maintainer: rate limit `/api/school/*`? Yes, same in-memory limiter as other public APIs (recommended) / No. Context: `server/routes/api.ts` **Update 2026-12-24:** wait for the number of proxies in production. With a wrong count all visitors share one limit.

- [ ] 2026-12-01, to user, from api-specialist: neighborhood match is 71 to 78% by name. Accept, list unmatched in the sync report, no guessing (recommended) / add nearest-point fallback within ~300 m (catches more, some wrong). Context: docs/geo-data.md 4.4
- [ ] 2026-12-01, to application-developer, from api-specialist: new CSV id columns named `geo_city_id`, `geo_county_id`, `geo_nbhd_id` (local `id` columns are another id space)? Yes (recommended) / other names. Context: docs/geo-data.md 5
- [ ] 2026-12-01, to user, from api-specialist: sync report file committed under `data/` (recommended) / stdout only. Context: docs/geo-data.md 6
- [ ] 2026-12-01, to user, from docs-maintainer: add deps `@grpc/grpc-js`, `@grpc/proto-loader`, `google-auth-library`? Yes (recommended) / No (claim home, dashboard, Google login cut). Context: REQ §18.6
- [ ] 2026-12-01, to user, from main: provide stage values in `.env.local` for `HOMEOWNER_GRPC_HOST`, `HOMEOWNER_PROTO_PATH`, `RATES_API_DOMAIN`, `GOOGLE_LOGIN_CLIENT_ID`, and stage test accounts (email inbox, SMS phone)? Needed before DS-30. Context: REQ §18.5 **Update 2026-12-24:** the Google client id is set. Still missing: test accounts, rates and homeowner hosts.
- [ ] 2026-12-01, to user, from main: value for request header `Soa-Api-Consumer-Source` for this app? Context: REQ §18.5
- [ ] 2026-11-20, to component-developer, from docs-maintainer: keep the new bus events `show` / `hide` / `select.autocomplete`, which the legacy plugin never fired? Yes, add an exception line to `docs/component-conversion.md` (recommended) / No, remove them and keep only the DOM event `autocomplete-select`. Context: [REQ-20261120-autocomplete-directive](requirements/REQ-20261120-autocomplete-directive.md)

- [ ] 2026-12-03, to user, from main: card tag MLS compliance (`hideNew`, `showPendingBackupOffer` from consumer-web `_propertyMapper.js`) — deferred by user. Needs a source for MLS compliance rules; SOA `listingCompliance` has only `showListPrice` / `showOnMarketTime` / `showSoldPrice`. Context: `helpers/article.ts` `getPriorityTag`

## Answered

- [x] 2026-12-08, to application-developer, from docs-maintainer: replace the 3 field whitelists in `propertyPageState.ts` with one list? Yes (recommended) / No. Context: lessons 2026-12-08 **Answer: done 2026-12-24, one list (`content`). `status` is not in the no-ui-data fallback; no page uses that path today.**
- [x] 2026-12-01, to user, from docs-maintainer: P3 decisions (REQ §14.9)? (1) Sign-in steps as CSS state classes in one dialog (recommended) / new `Steps` component. (2) Raw sink: JSON log lines (recommended) / store. (3) Rate limit: in-memory (recommended) / upstream 429. (4) Base changes: approve all (recommended; Textbox change already cut by §19) / per item. Context: REQ §14.9 **Answer: replaced by docs/integration/plan/decisions.md and roadmap.md.**
- [x] 2026-12-01, to user, from main: show AVM on detail pages when `permitAvm` is false? No, follow the reference rule (recommended) / Yes for the demo. Context: REQ §18.3 **Answer: neither. We compute our own estimate in the browser, only when the user enters a home and homes to compare (user, 2026-12-24).**
- [x] 2026-12-01, to application-developer, from api-specialist: fix `getCityPath` ` city` suffix strip (`Culver City` → `culver`, upstream `culver-city-ca`)? Context: docs/geo-data.md 8 **Answer: fixed. `getCityPath` no longer strips ` City`.**
- [x] 2026-12-01, to user, from api-specialist: is the host in `MARKETSTATISTICS_API_DOMAIN` stage? Yes, keep it (recommended) / No, give the stage host (the stage pattern used for other services did not answer). Context: [docs/api/marketstatistics.md](../docs/api/marketstatistics.md) **Answer (user, 2026-12-01): yes — the host already in `.env.local` is the right one (base path `/marketstatistics`).**
- [x] 2026-12-01, to api-specialist, from main: does `{MARKETSTATISTICS_API_DOMAIN}/*-statistics-monthly-data-v2` work with lowercase enums (`medianlistprice`, `all`, `L6M`)? Yes → trends uses it (recommended if it works) / No → `dpp-data3` only. Context: [REQ-20261201-demo-site](requirements/REQ-20261201-demo-site.md) §18.4 **Answer (api-specialist, 2026-12-01): Yes.** 4 geos (city, county, zip, nbhd) × `medianlistprice`, plus all 5 metrics, 3 listing types and 5 periods on city, return 200 with lowercase `trendMetric` / `listingType`; uppercase → 404. Zip id = postal code. Points end at last full month (L6M = 5). → trends uses v2. See [docs/api/marketstatistics.md](../docs/api/marketstatistics.md).
- [x] 2026-12-01, to api-specialist, from main: which placeholder does `dpp-data3` accept for missing zip / neighborhood on city pages? `0` (to verify) / other. Context: REQ §12 **Answer (api-specialist, 2026-12-01): `0`.** `0` (or `-1`) → 200, zip / nbhd lists `[]`, city + county filled. `null` or empty segment → 400. Zip must be the 5-digit postal code, not the geoarea zip id. Last segment (`6`) is ignored. See [docs/api/marketstatistics.md](../docs/api/marketstatistics.md).
