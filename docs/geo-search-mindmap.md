# Geo search: mind maps

How a sentence becomes a search link. Eight maps, one per slide. The images are SVG: insert them in slides as they are. Checked against the code on 2026-12-23. Dashed boxes are planned, not built.

More: [geo-data.md](geo-data.md), [geo-canvas-feedback.md](geo-canvas-feedback.md), [link standard](integration/links/standard.md), [geo design](integration/geo/design.md). Presentation page: `/about/geosearch`. Requirements and handoff: [geo-search-presentation.md](geo-search-presentation.md).

## 1. The whole flow

![The whole flow](images/geo-search/1-overview.svg)

| Step          | Technology                                     | Code                                                            |
| ------------- | ---------------------------------------------- | --------------------------------------------------------------- |
| Input         | Web Speech API                                 | `client/src/components/GeoCanvas.vue`                           |
| Clean English | Browser `Translator`, edit distance            | `client/src/utils/translate.ts`, `helpers/geoCanvas/extract.ts` |
| Split and tag | Regex, winkNLP in a Web Worker                 | `extract.ts`, `client/src/components/geoCanvas/tagger.ts`       |
| Understand    | Rules and a vocabulary. No LLM                 | `extract.ts`, `proximity.ts`, `data/comps/geoCanvasVocab.js`    |
| Find data     | IndexedDB packs, in-memory `Map`, our Node API | `runtimePlace.ts`, `poiSearch.ts`, `schoolSearch.ts`            |
| Build links   | Pure functions                                 | `filterLinks.ts`, `poiSearch.ts`, `schoolSearch.ts`             |
| Reply         | Sentence templates, canvas                     | `reply.ts`, `GeoCanvas.vue`                                     |

Example: `um show me 3 bed homes in autsin tx under 500k` -> `/property/tx/austin?price=_500000&bed=3_`

## 2. From raw input to clean English

![Clean English](images/geo-search/2-clean-english.svg)

Translation needs Chrome or Edge 138 or later. Other browsers search the text as typed.

## 3. How place data takes part in extraction

![Place data in extraction](images/geo-search/3-place-data-in-extraction.svg)

The place index is not the last step. It helps before, during and after extraction. Code: `helpers/geoQuery.ts`.

Worked example, `autsin tx`:

1. `autsin` is unknown. The closest word is the place word `austin`: two swapped letters count as one change.
2. `austin` and `tx` are found by name. `tx` is a state.
3. Several places are named Austin. The state adds 3 points to the one in Texas, which is also the biggest city.
4. `tx` joins it: one place, Austin, TX. It is marked as spell-fixed.

## 4. Filter, place, school, workplace or POI

![Priority](images/geo-search/4-priority.svg)

| Sentence                                    | Result                                           |
| ------------------------------------------- | ------------------------------------------------ |
| `salt lake city homes`                      | Place: Salt Lake City                            |
| `log cabin in denver`                       | Filter: home type. Place: Denver                 |
| `near austin high school`                   | School. No Austin place                          |
| `near stanford hospital in palo alto`       | POI: Stanford Hospital. Place: Palo Alto         |
| `near a gym and near google in austin`      | POI: Google only. Place: Austin                  |
| `my friend Jackson wants a condo in austin` | Filter: condo. Place: Austin. Jackson is dropped |

## 5. When two parts disagree

![Conflicts](images/geo-search/5-conflicts.svg)

## 6. One link rule for every content type

![Links](images/geo-search/6-links.svg)

The rule: [link standard](integration/links/standard.md). It is the shape property links have today.

## 7. One geo, two forms

![Geo](images/geo-search/7-geo.svg)

Where the data comes from:

| Data      | Source                                                    | Local files                      | SOA call when a user searches |
| --------- | --------------------------------------------------------- | -------------------------------- | ----------------------------- |
| POI       | Overture Maps (open data)                                 | `data/poi/<st>.csv`              | No                            |
| Workplace | The same POI files, plus 291 offices researched by hand   | `data/poi-curated/employers.csv` | No                            |
| School    | NCES (open data): CCD public, PSS private, EDGE positions | `data/schools/<st>.csv`          | No                            |
| Listing   | SOA property API (`PROPERTY_API_DOMAIN`)                  | None                             | **Yes, always**               |

Some school rows and all ratings are unmarked data: no open source is marked for them. Details: [geo design](integration/geo/design.md#where-the-data-comes-from).

The POI files hold workplaces, universities, hospitals, malls, airports and stadiums. They hold **no gyms, restaurants, cafes or grocery stores**. `near a gym` is understood, but there is no gym row to show.

Design: [geo design](integration/geo/design.md). All functions: [geo reference](integration/geo/reference.md).

## 8. The improvement loop

![Feedback loop](images/geo-search/8-feedback-loop.svg)

| Step     | Command or place                                            |
| -------- | ----------------------------------------------------------- |
| Vote     | `/geo`                                                      |
| Store    | `logs/geo-canvas-feedback/`, admin page `/geo/console`      |
| Replay   | `npm run feedback:cases`, `npm run feedback:replay`         |
| Judge    | `npm run feedback:review`                                   |
| Fix      | Skill `geo-vocab-evolve`; the list: `npm run feedback:open` |
| Multiply | `npm run paraphrase:check`                                  |
| Score    | `npm run eval:geo -- --compare`                             |
| Close    | `npm run feedback:promote`                                  |

State on 2026-12-23: 29 votes (19 bad, 10 good). 466 scored cases, all pass. They are known cases, so this is not the accuracy for new users.

## Found while checking

Not fixed. Good first cases for the loop:

| Sentence                                  | Problem                                                            |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `homes near 30.2672, -97.7431`            | Read as a POI named "30" (GEO-05)                                  |
| `I work at Dell near a gym in round rock` | Workplace becomes "Dell Near A Gym"                                |
| `homes near whole foods in austin`        | The POI is right, but the shown text is corrected to "whale woods" |
