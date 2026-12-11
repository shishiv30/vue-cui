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
