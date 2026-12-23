# Geo canvas vocab rounds

Training log for `data/comps/geoCanvasVocab.js`. Cases: `test/geoCanvas.vocab.cases.test.js`. Phrases: `notes/research/geo-canvas-search-phrases.md`. Plan: 20 rounds, one theme each (SEO research → cases → sonnet fix → haiku verify → this log).

## Round 1 — Property types

- Cases: 11 (r1). Pass 3 → 11. Geo canvas + school suites: 262 pass.
- Vocab: added penthouse; brownstone, rowhome, twin home, villa, patio home; bungalow, cottage, rambler, farmhouse, lake/beach house, zero lot line; log cabin; tiny house/home, modular, double/single wide; 4-plex, quadplex, 2/4 unit, two family; buildable lot, farm land, ranch land.
- extract.ts: a multi-word place candidate equal to a propertyType phrase is dropped ("log cabin" was resolving to tx/log-cabin).
- Kept: bare farm/ranch/cabin → other. "ranch style" not a type (fixture expects singleStory intent).
- Open: SEO agent used no live search this round; require WebSearch next rounds. Pre-existing, not geo: test/property.test.js:346 fails; lint no-undef `__APP_BASE__` in client/js/core/router.js.
- Next: round 2 — listing status.


## Round 2 — Listing status

- Cases: 10 (total 21). Pass before 18/21 (r2: 7/10) → after 21/21. Geo + school suites: 272 pass.
- SEO: live WebSearch used (portals, lender guides; Reddit returned nothing). 20 phrases in phrase bank.
- Vocab: distressed intent + reo, reo properties, reo homes, auction, auction homes, foreclosure auction, pre foreclosure, preforeclosure. Sold status + off market, off-market, off the market (→ INACTIVE).
- Code: none.
- Dropped: "hud homes" (hits subsidized intent; ambiguous).
- Open: pending / under contract / price reduced / just listed / coming soon have no filter field — need a field before cases. Known failures unchanged (property.test.js:346, router.js `__APP_BASE__` lint).
- Verify: npm test 558/559 (known), lint 1 (known), build:vite OK.
- Next: round 3 — beds/baths phrasing.

## Round 3 — Beds/baths phrasing

- Cases: +16 (37 total). Baseline 34/37 → 37/37.
- SEO: 21 phrases in the phrase bank (Redfin/Zillow/Compass/Homes.com landing pages; no autocomplete data returned).
- Code (`helpers/geoCanvas/extract.ts`, `joinNumbers`):
  - "single" = 1 only before a bed/bath word ("single family", "single story" unchanged).
  - "N and a half" + bed/bath → N.5 (minBath 2.5, 1.5).
- Case fix (designer): "studio apartments" keeps `propertyTypes: ['condo']` (apartment → condo is intended).
- Verify: geo + school suites 288/288; `npm test` 574/575 (known pin theme); lint 1 known error; `build:vite` pass.
- Open: `WORD_NUMBERS` lives in extract.ts, not vocab — move to vocab later (round 20).
- Next: round 4 — price amounts.

## Round 4 — price amounts

- Cases: +24 (61 total). Baseline 58/61 (after fixing 4 own expectations: "houses" → single_family is intended).
- Already worked: under/over/up to/max/at least, k/m/grand/thousand, $250,000, half a million, 300-400k, from X to Y.
- Vocab: `RANGE_WORDS.max` += 'sub'.
- extract.ts `joinNumbers`: "a million/thousand" → 1m/1k; "the 300s" → 300000–399999.
- After: 61/61; geo+school 321/321; npm test only known pin-theme fail; lint only known `__APP_BASE__`; build:vite pass.
- Skipped: "around 400k" (±10% rule unsourced; decide in round 19/20).
- Next: round 5 — down payment / equity (`PRICE_CUES`).

## Round 5 — down payment / equity

- SEO: 21 phrases, 14 sources (4 WebSearches). NerdWallet calculator defaults ~20% down. No autocomplete/PAA/Reddit direct data.
- Cases: +14 (total 75). Before 61/75, after 75/75. Geo suites 260/260. `npm test` 612/613 (known pin theme). Lint: known `__APP_BASE__` only. build:vite ok.
- Vocab: new `PRICE_CUES` (down cues: down payment, downpayment, put down, down, equity; link words with/of; window 4; `defaultDownPct: 20`; pct markers %, percent, pct).
- extract.ts: down amount (>=1000) next to a down cue → one `maxPrice = amount / pct` chip (explicit % else default 20). "20% down on a 500k home" → explicit price wins (maxPrice 500000).
- Open: SEO proposed ±10% around an explicit price ("10% down on 400k") — kept maxPrice only; decide with "around X" (r19/20).
- Next: round 6 — monthly payment / pre-approval / budget.

## Round 6 — monthly payment / pre-approval / budget

- Cases: +12 (87 total). Baseline 78/9 → 87/0. `npm test` 629/630 (known pin theme only). Lint: known `__APP_BASE__` only. build:vite OK.
- Vocab `PRICE_CUES`: `approved` cues, `monthly` cues + `monthlyLead` (a/per), `monthlyToPrice: 160`, `buyMonthly` (payment/mortgage/afford/piti), link += 'for'.
- extract.ts: pre-approval cue + amount → maxPrice; monthly amount → maxPrice ×160 only with a `buyMonthly` word in the raw query. Bare "$3000/month" stays rent (fixture `geoCanvasFilters.js:88`).
- Changed my own case: '3 bed under 2200 a month' → '3 bed with mortgage under 2200 a month' (bare monthly = rent).
- Open: SEO suggests ×153 (7.0% rate, all-in PITI); kept 160. "payment" is spell-corrected to a place by the geo index — add common money words to PLACE_GUARDS/STOP list (r18). Loan amount ("$400k mortgage" → price ÷0.8) not done (r7).
- Next: round 7 — income and loan types.

## Rounds 7–10 — income/loan, fees, rent, size (batched; user asked to run without stops)

- Cases: +35 (122 total). Baseline 109/13 → 122/0. Geo suites 323/323. `npm test`: known pin-theme fail only. build:vite OK.
- SEO: 15 phrases per round in the phrase bank. Income multiple 4x (range 3x–4.5x, lender 28/36 rule).
- Vocab: `PRICE_CUES` += income, incomeTail, afford, `incomeToPrice: 4`, loan, `rentMin: 300`; new `ACRE_FRACTIONS` (half, quarter); `NUMBER_CUES.hoa` += dues; intents: first time buyer → budget, cash only → distressed, utilities included → rental.
- extract.ts: income × 4 → maxPrice (needs afford word); loan amount ÷ 0.8 → maxPrice; one trailing sqft unit covers a range; fraction acre → minLot; HOA cue absorbs "monthly"; rent word lowers price floor to rentMin. "mortgage" no longer spell-corrected to a place.
- Open: "all bills paid" (TX = utilities included) not added; "no ccrs" no field.
- Next: rounds 11–14.

## Rounds 11–14 — features, metric synonyms, intents (batched)

- Cases: +45 (167 total). Baseline 152/15 → 167/0. Geo suites 368/368. build:vite OK. `npm test`: known pin-theme fail only.
- SEO: rounds 11–18 phrases added (12 each). Real slang: sfh, bsmt, adu, REO; "garage" and "pool" top Zillow terms.
- Vocab words only: metric phrases (growth, homeValue, unemployment, age, education, ownership, income, schools); "booming" moved intent → growth metric; starter homes → budget; airbnb → shortTerm; "fixer upper house(s)" → deal; ranch home(s) → single_family.
- Open: bare "fixer upper" stays distressed (older test expects it) vs deal — decide r20.
- Next: rounds 15–18.

## Rounds 15–19 — SEO long-tail, questions, typos, noise, mixed (batched)

- Cases: +40 (207 total). Baseline 198/9 → 207/0.
- Vocab: schools words (best/good/great schools) → schools metric; "families" → family; "how much is a house" → homeValue; "lot house(s)" → single_family; "all bills paid" → rental; STOP_WORDS += payment(s), mortgage, dues, salary; `WORD_NUMBERS` moved to vocab; new `PLAIN_PHRASES` (how much house, buy a house, i sold my house…) carry no filter.
- extract.ts: imports PLAIN_PHRASES / WORD_NUMBERS; strict min for sqft ("over 2000 sqft" → 2001).
- Changed my case: "built after 2010" keeps minYear 2010 (fixture `geoCanvasSearchPatterns.js` expects inclusive year).

## Round 20 — regression sweep

- Vocab cases 207/207. `npm test` 748/749 (known pin-theme only). Lint: known `__APP_BASE__` only. build:vite OK.
- Closed: payment/mortgage spell-correction, WORD_NUMBERS in vocab, loan amount → price, "all bills paid".
- Still open: "around 400k" ±10% rule; down-payment range; statuses with no filter field (pending, price reduced, coming soon); bare "fixer upper" distressed vs deal; ×160 vs ×153 monthly; year strict vs sqft strict inconsistency.

## Round 20: last place decision wins

- Change-of-mind cues extended: `change to`, `switch to`, `back to`, `go back to` (+ variants). The last cue in the query wins; the first place after it is the pick.
- A place named twice sits at its latest mention, so "denver → boulder → back to denver" ends on Denver.
- Cases: `test/geoCanvas.vocab.cases.test.js` round 20.

## Round 21: exclude vs top priority per place

- Place chips carry `stance`: `exclude` ("not X", "except X", "X is too expensive") or `prefer` ("prefer X", "X instead of Y", "X is my top choice", the place after the last change cue).
- An excluded place is kept and struck, wherever it was said. Before, a "not X" penalty pushed it under the minimum score and it vanished (`pickGeoMentions` now checks the minimum without the context penalty).
- New prefer cues: `love`, `really like`, `top choice`, `first choice`, `number one`. Those phrases no longer leak a "best" metric.
- Cases: round 21 in `test/geoCanvas.vocab.cases.test.js` (asserts `stance`).

## Round 22: a decision picks the next place

- Trigger: `我决定在奥斯丁买房子在去看过旧金山的房价对比之后` (translated to English first) picked San Francisco.
- `WANT_CUES.DECIDE_BEFORE` (`decided`, `settled`, `made up my mind`, `will buy`…) joins the change-of-mind cues: the first place after the last cue is the pick, even if more places follow ("… Austin after comparing San Francisco prices").
- A place negated after the cue ("decided not to buy in dallas") is skipped.
- Cases: round 22 in `test/geoCanvas.vocab.cases.test.js`.

## Round 23: like vs don't like, clause-wide

- Trigger: `house in austin, I dont like buy house in san jose` kept San Jose.
- `WANT_CUES.NEG_VERB` (`dont like`, `dont want`, `hate`, `wouldnt`, `tired of`, `stay away from`, `cant afford`, `rule out`, `anything but`…) excludes a place up to 6 generic `NEG_GAP` words later ("buy house in", "to live in"). Any other word in between ("a condo in austin") keeps the negation on that word.
- "anything but X" no longer splits the clause at "but"; "dallas no, …" excludes Dallas; a list after a negation stays negated ("avoid dallas and fort worth").
- Cases: `test/geoCanvas.intent.test.js` (45 phrasings: likes, dislikes, decisions, origin → target moves, lists).

## Round 24: contrast breaks and comparatives

- `WANT_CUES.CONTRAST` (`but`, `however`, `anyway`, `somehow`, `yet`, `still`, `that said`, `on the other hand`, `nevertheless`…) splits clauses. A liking said before the last contrast word drops to neutral, so a later place wins ("i love austin, that said dallas is cheaper" → Dallas). Dislikes stay.
- Comparatives between two places in one clause: "A <word> than/as B" picks A unless the word is in `COMPARE_WORSE` (`worse`, `less`, `not as`, `more expensive`…), then B. `COMPARE_BEATS` (`beats`, `over`, `>`) and "prefer A to B" pick A. The loser is excluded.
- New `PREFER_AFTER` (`is the best`, `would be better`…) and `NEG_AFTER` (`is the worst`, `is overpriced`…). `as well as` / `nor` join a list.
- Cases: 34 more in `test/geoCanvas.intent.test.js` (79 total).

## Round 25: winkNLP sentiment fallback

- The NLP worker (`tagger.ts`) scores each clause (`clauseSpans` in extract.ts) with winkNLP sentiment; every tag carries its clause `mood`.
- `wantOf` uses it only when no cue word decides: mood ≤ −0.2 excludes the place if the clause holds no filter ("no hoa homes in austin" is safe); mood ≥ 0.3 prefers it.
- winkNLP misses some words ("sketchy", "nightmare"): those went to `NEG_AFTER`. "dont mind X" is a yes.
- Rules-only (no tags) behavior is unchanged. `test/geoCanvas.intent.test.js` runs every case with and without tags, plus 8 mood-only cases.

## Round feedback-1: "rent room house"

- Report: "show rent room house closer to hospitial in austin tx" kept metric `rent` and lost `searchPropertyStatus: 'FOR_RENT'`.
- Cause: the rent-before-home-type rule (`rentHome` in extract.ts) looked only at the next word; "room" sat between "rent" and "house".
- Fix: a bare "room" / "rooms" after rent is skipped when looking for the home type. No room-rental filter exists beyond the "room for rent" cue, so "room" stays noise.
- Cases: 3 (`round: 'feedback'` in `test/fixtures/geoVocabCases.js`): the report, "rent a room in austin", "room for rent in austin tx".

## Round paraphrase-1: first paraphrase mining pass

- Before: 165 paraphrases, 144 pass, 15 fail. After: 158 pass, 1 fail, 6 bad-expect. Eval no drop (exact 1).
- "closer to" / "closest to" / "next to" added to the `proximity` dimension words (they were only in `PROXIMITY_CUES`).
- `NUMBER_CUES`: `after` is a year anchor and `construction` a year word, so a bare "after 2025" (4-digit 1900-2100 only) and "new construction after 2025" give `minYear`. extract.ts: a live `minYear` strikes the `isNewConstruction` flag ("new build after 2025" = built after, not the flag).
- extract.ts: a bare "nearby" / "near by" / "close by" with only a home type besides it ("any houses nearby") becomes the Near Me intent. Other dims keep the plain `Near` chip ("similar homes nearby").
- `SITE_WORD` (poiSearch.ts): typos "ofice" / "ofis" after a brand ("apple ofice").
- Cases: 5 (`round: 'paraphrase-1'` in `test/fixtures/geoVocabCases.js`).
- Open: "apple office nearby houses" needs a postfix cue ("<poi> nearby"): the cue takes "houses" as its target and the brand is lost. Needs a proximity.ts change (target before the cue).

## Round feedback-2: "new build after 2025", "closer to lower office"

- Report "search new build after 2025 nearby austin 3b 2b" gave `construction=true&sort=year&order=desc`. Expected `year=2025_`. The upstream cannot sort by year, so the `yearDesc` / `yearAsc` intents and the `year` sort column (`helpers/filter.ts`) are gone. Never emit a query string the upstream does not support.
- `yearNot`: a unit after the number ("after 2000 dollars deposit") means it is not a year.
- Report "I would like to see house for sale closer to lower office" did not search. Cause: winkNLP scored the clause -0.5, and that mood negated the near phrase. `proximity.ts` now ignores mood; only cue words negate a near phrase.
- The replay ran without winkNLP tags, so it passed while the browser still failed. It now uses the tags.
- Cases: `test/geoCanvas.searchUrl.test.js`, `test/geoCanvas.sort.test.js`, `test/geoCanvas.anchorPlace.test.js`, `test/fixtures/geoVocabCases.js`.

## Round feedback-3: apt, school typo, "apple office nearby houses"

- Open reports 3 -> 0. Paraphrase 159 pass, 0 fail, 6 bad-expect. Eval: compare ok.
- "apt" / "apts" are condo words.
- "elementray" / "elementry" read as "elementary" (`helpers/schoolSearch.ts`).
- "<brand> office / hq / campus nearby" at the start of a query is a workplace anchor (`SITE_FIRST`, `helpers/poiSearch.ts`). Closes the paraphrase-1 open item.
- Cases: 6 (`round: 'feedback-3'`).
- Partial school name takes the best match (user decision): `bestFirst` in `helpers/schoolSearch.ts`.
- Several schools of that name: the nearest to the user's location first; unknown location: the bigger one.
- A named school or workplace lists every match in the area / nearest city, no cap. Category searches and unnamed school lists keep their caps.

## Round feedback-4: "closer to Austin?"

- Report "Is there a house closer to Austin?" (translated from Chinese) gave the POI chip "Near Austin · 3 mi" instead of the plain `Near` chip.
- Cause: `STOP` (`helpers/geoCanvas/spans.ts`) did not end a near target at `?` or `!`, so "Austin?" did not match the place "Austin" and became a workplace name.
- Fix: `STOP` ends at the same punctuation as `CLAUSE` (`? ! …` added).
- User decision: this query is the plain city search (`/property/tx/austin`). "is there a house" / "are there any houses" joined `PLAIN_PHRASES`: any home, no single family filter.
- Cases: 3 (`round: 'feedback-4'`).
- URL test: `test/geoCanvas.searchUrl.test.js`.
