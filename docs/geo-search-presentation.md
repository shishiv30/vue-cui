# Geo search presentation

Handoff for the live talk page `/about/geosearch`. Content and requirements first. Then what is already built, and where to start.

Audience: a person who will present geo search, and the agent who finishes the page.

Related: [geo-search-mindmap.md](geo-search-mindmap.md), [geo-canvas-feedback.md](geo-canvas-feedback.md), [geo design](integration/geo/design.md).

## For Claude: start here

The page exists. It is not presentation-ready. Finish the look, the diagrams, and the motion. Keep the facts in this doc.

**Entry**

| What              | Where                                                                            |
| ----------------- | -------------------------------------------------------------------------------- |
| URL               | `http://localhost:3000/about/geosearch`                                          |
| Header            | Document → Geo Search                                                            |
| Page              | `client/src/pages/GeoSearchAbout.vue`                                            |
| Slide copy        | `client/src/pages/geoSearchAbout.ts` (`GEO_SEARCH_SLIDES`)                       |
| Diagrams          | `client/src/pages/GeoSearchAboutVisual.vue`                                      |
| Styles and motion | `client/src/pages/GeoSearchAbout.scss` (forwarded from `client/scss/index.scss`) |
| Route             | `client/src/router.ts` (`/about/geosearch`)                                      |
| SSR title         | `server/index.ts` (`DOCUMENT_PAGES`)                                             |
| Menu              | `client/src/components/headerModel.ts`                                           |
| Test              | `test/about.geosearch.ssr.test.js`                                               |

Run: `npm run dev`, then open `/about/geosearch`. Hash `#1` … `#17` jumps to a slide.

**Already built**

- Route, SSR, Document submenu, header on the page.
- 17 slides, in the order below.
- Keyboard, swipe, Previous / Next, dots, hash.
- Step slides show 2–4 terms and their core function names.
- Each slide has one picture and a timed CSS motion that plays when `.geo-slide.active`, and again on each visit. Pictures are SVG; Demo, Tech and Q&A are HTML so the text stays readable.
- Each idea appears once. What a drawing shows is described in the slide's `visual` field (its `aria-label`).
- Base styles are the end state, so reduced motion only turns animation off.
- Tests cover SSR markup and the menu.

**Not finished**

- The user has not signed off the look or the motion, on phone or desktop.
- Parser gaps: see "Facts that must stay true".
- Mind map SVGs named in [geo-search-mindmap.md](geo-search-mindmap.md) (`docs/images/geo-search/*.svg`) are not in the repo. The page does not use them.

Do not change parser code, geo packs, or `/geo` unless a slide fact is wrong.

## Goal

A visitor opens Document → Geo Search and walks a talk:

1. What this search is, and that it runs on the device.
2. How a sentence becomes a property link.
3. How it learns, why it is cheap, and what it is built with.

The page is a slide deck, not a long article.

## Facts that must stay true

Correct these if a slide drifts.

- This is **closed-vocabulary NLU**, not a generative LLM. The parser maps language onto a whitelist. It cannot generate free text.
- **On-device**: after the first sync, parsing and geo matching run in the browser (NLP tags in a Web Worker). Listings, first downloads, school name lookups, POI name lookups for a query with no place, and street addresses need the network. Do not say "fully offline" or "decentralized".
- Voice (Web Speech API) and translation (Chrome / Edge 138+, model download) may need the network. Other browsers search the text as typed.
- The service worker registers in production builds only.
- **Loading**: the search box syncs place packs for **all states** (4 in parallel, changed ones only). School and POI packs load **by state** when a query or the user's location needs them. Workplaces live in the POI packs.
- Spelling is fixed by the parser (word list and place names), not by the input step.
- The lists and regex are hand written and grown by feedback and tests. It is not a trained model.
- Conflicts are decided at the **end** of parsing: negation, comparison, change of mind, contrast, then the later mention. Listed places both stay.
- **No database-by-database search order.** Cue words set the type. Multi-word place names claim words first, then vocabulary, places, school, POI. Among POIs: workplace, then a named place, then a kind.
- `near google in austin` is a named POI anchor. A **workplace** needs a work cue (`i work at google`).
- **Find**: name and zip are hash lookups (up to 4 words), then scored (population, named state, zip, capital letter, spelling, past clicks). The tree only gives parents (city → county → state). No cross-database fallback.
- No place named: the user's city is used for filters when already known; a school, POI or "near me" query asks for location. Two close same-name places: it asks.
- The parser ends at a geo plus filters. **Listings come from the property API.**
- Votes feed a later review loop that may use an AI agent; live search calls none. A person marks a report fixed. Clicks on results boost that geo on this device.
- Known gaps: some POI kinds are missing (cafes, groceries). A second POI in one sentence is dropped.

Worked examples (real parser output):

- `um show me 3 bed homes in autsin tx under 500k` → 3+ beds, Austin, TX (fuzzy), Price ≤ $500K.
- `3 bed homes in austin under 500k` → `/property/tx/austin?price=_500000&bed=3_`
- `3 bed 2 bath condo under 500k in austin` → 3+ beds, 2+ baths, Condo, Price ≤ $500K.
- `not dallas, rather austin` → Dallas excluded, Austin wins.
- `i work at google` → workplace; `near austin high school` → school; `near stanford hospital` → POI (hospital); `salt lake city homes` → Salt Lake City, UT.

## Presentation requirements

### Layout

- Keep the site header. The deck fills the rest of the viewport.
- One slide at a time, centered horizontally and vertically.
- A short subtitle (no numbers), a title, one picture, a few words.
- Phone and desktop. Reduced motion: show the end state.

### Picture and motion

- Every slide has one picture and a motion that explains it, cause then effect.
- Each idea appears once. CSS owns the motion. JS only switches `.active`.

### Talk controls

- Previous / Next, dots, Arrow keys, swipe. Hash `#n` for slide `n`. First slide is in the SSR HTML.

### Repo rules

- No CSS in `.vue` files. Page styles stay in `GeoSearchAbout.scss`.
- English only. One `h1` on the first slide, `h2` after that.
- Do not add a new library widget for this page.

## Slide order

| #   | id       | Subtitle            | Content                                                                                                                | Functions                                                             |
| --- | -------- | ------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | title    | What it does        | Three columns (you, place search, property search): ask, understand, show homes                                        |                                                                       |
| 2   | device   | Runs on your device | Three columns (you, browser, static server): sync, cut, keep going. Footnote: listings and new states need the network |                                                                       |
| 3   | flow     | The big picture     | Input → keyword → place / filter / metric → winner → link                                                              |                                                                       |
| 4   | load     | Load the data       | Update check, saved on device                                                                                          | `syncGeo`, `syncSchools`, `syncPois`                                  |
| 5   | input    | Input               | Keyboard, voice, language → input sentence                                                                             | `toEnglishQuery`, `correctWord`                                       |
| 6   | bench    | Keyword             | Extra words drop; keywords go to the keyword list                                                                      | `tagQuery`, `extractQuery`                                            |
| 7   | filters  | Filter              | Keyword → word lists → allowed filters → filter                                                                        | `extractQuery`, `benchChips`                                          |
| 8   | metric   | Metric              | Place number shown first; high / low home value → price filter                                                         | `extractQuery`, `benchChips`, `buildFilterLinks`                      |
| 9   | kind     | Place               | Clue words pick the place type                                                                                         | `extractQuery`, `parseSchoolQuery`, `parsePoiQuery`                   |
| 10  | find     | Place               | Name list, score, bigger area; ask / your city / no search                                                             | `searchGeoCandidatesByWords`, `searchParentsByGeo`, `addRuntimePlace` |
| 11  | winner   | Winner              | Conflict; wishes, then order                                                                                           | `wantOf`, `pickGeoMentions`                                           |
| 12  | link     | Link                | Place + filters → link                                                                                                 | `buildFilterLinks`, `getCanvasLinks`                                  |
| 13  | learn    | Learning            | Vote loop; clicks move places up                                                                                       | `rememberPick`, `geoPrior`                                            |
| 14  | demo     | Demo                | Typed sentence → link; `/geo`                                                                                          |                                                                       |
| 15  | benefits | Benefits            | No AI fees, fixed words, learns                                                                                        |                                                                       |
| 16  | tech     | Tech                | Input, language, data, app, offline, quality                                                                           |                                                                       |
| 17  | qa       | Q&A                 | ChatGPT for homes? Offline? Invent a place? Why "AI"?                                                                  |                                                                       |

Shared words: input, keyword, place, filter, metric, winner, link; one shape and colour each. Step diagrams show concepts, not sample data. A metric is a `METRICS` entry: only one with a profile field is benched.

Use everyday words on slides: input sentence, keyword list, place, allowed filters, split / label words, fix typos. "Closed-vocabulary NLU" appears once, in Q&A.

## Acceptance

The page is done when all of these are true:

- [ ] Document → Geo Search opens `/about/geosearch`.
- [ ] 17 slides, in the order above, facts match this doc.
- [ ] Each slide is centered on phone and desktop.
- [ ] Each slide has one clear picture with motion that explains it.
- [ ] No slide repeats the same list in the picture and again as text.
- [ ] Keyboard, swipe, dots, and hash work.
- [ ] `npm test`, `npm run typecheck`, and `npm run build:vite` pass.
- [ ] The user checks the look. Agents do not screenshot-review.

## Out of scope

- Parser, vocab, or pack changes.
- A live `/geo` embed inside the deck.
- New npm packages.
- Chinese copy.
