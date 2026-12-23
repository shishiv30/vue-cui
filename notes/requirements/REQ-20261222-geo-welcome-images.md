# REQ-20261222-geo-welcome-images: Welcome images for cities, counties and states

| Field        | Value                                        |
| ------------ | -------------------------------------------- |
| Status       | in-progress                                  |
| Owner (dev)  | application-developer                        |
| Requested by | user                                         |
| Branch / PR  | `master`                                     |
| Release      | —                                            |
| Related docs | `docs/open-data-sync.md`, `docs/geo-data.md` |

## Why

Every property search uses the same `welcome.webp`. The user wants a landscape photo of the searched place, from a free source (no AI generation).

## Scope

- In: top 500 cities, all states; geo canvas background (`/geo` and the property page chat).
- Out: a banner on the property search page (built, then removed by the user).
- Out: county photos (pilot: one third were courthouses, about 320 MB for all). Counties show their state's photo; one can be added by hand.
- Out: listing detail, neighborhood or zip photos of their own.

## Requirements

- [x] R1 `npm run sync:geo-images` downloads free-license photos from Wikimedia, is resumable and obeys rate limits.
- [x] R2 Each photo has its author, license and source in `data/geo-images.csv`.
- [x] R3 State and city searches use their own photo; counties use their state's; zip and neighborhood use their city's.
- [x] R4 No photo: city → county → state → no photo.
- R5 dropped: search page banner (the user removed it).
- [x] R6 A photo can be replaced by hand in `data/geo-images-override.csv`.
- [x] R8 Each state shows a well-known landmark (hand-picked, 50 of 50 downloaded).
- [x] R9 Geo canvas shows the photo of the found place behind the stage, faded (0.2 opacity, slight blur), with its credit.
- [x] R7 Top 500 city photos downloaded: 461 of 500; the rest show their state photo.

## Acceptance criteria

- [x] AC1 `test/geoImage.test.js` passes.
- [x] AC2 `npm run sync:geo-images -- --check` reports no broken row.

For human verification:

- [ ] `/geo`: "homes in austin", "78701", "travis county", "california" and a small town show a fitting photo; the text stays readable.

## Design and decisions

- Source: Wikipedia main photo, Commons categories (search is often too busy), Wikidata P18. Free, no key.
- Files in git: 1280px WebP, 88 MB in all.
- Reuse: `getImgCdnUrl`, `parseCsv` / `toCsv`, `initialGeoData`.

## Changelog

- 2026-12-22: created, plan approved by the user.
- 2026-12-22: user: state photos not good enough, use landmarks (R8); photo as geo canvas background (R9).
- 2026-12-22: user: remove the search page banner (R5 dropped).
- 2026-12-22: Texas pilot: 286 of 304 places. User: cities only; Texas county photos deleted.
- 2026-12-22: city run done: 461 of 500 cities, 50 states, 88 MB. Six cities picked by hand (Los Angeles, Washington, Boston, Racine, Cary, Gulfport).
