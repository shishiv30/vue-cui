# Geo canvas monkey test (2026-12-07)

10 testers, 375 cases, **267 pass / 108 fail** (some failures are wrong expectations, marked).
Runner and raw results were session-only and are not committed; fixed cases live in `test/fixtures/geoCanvasFilters.js`.

| #   | Tester          | Pass  |
| --- | --------------- | ----- |
| 1   | Typos           | 27/37 |
| 2   | Rooms shorthand | 28/36 |
| 3   | Price           | 26/37 |
| 4   | Types / status  | 31/37 |
| 5   | Intents         | 29/37 |
| 6   | Mind changes    | 18/36 |
| 7   | Noise           | 29/41 |
| 8   | Ambiguous geo   | 32/48 |
| 9   | Formatting      | 23/36 |
| 10  | Real users      | 24/30 |

Severity: **H** wrong place or wrong filter shown as final; **M** something the user said is lost; **L** nice to have.

## A. Place resolution

| ID  | Sev | Problem                                            | Example → actual                                                                                | Proposed fix                                                                                                                                 |
| --- | --- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | H   | A neighborhood beats a city + state named together | "greater austin texas area" → Austin neighborhood, Chicago IL                                   | State bonus must also count when the state name sits next to the city; a neighborhood never beats a city of the named state                  |
| A2  | H   | Typed state ignored in a tie                       | "springfield mo" → Springfield, MA                                                              | "mo" is in `WORD_CODES` (needs capitals); accept a lowercase code when it directly follows a place name                                      |
| A3  | H   | Common words become towns with no place cue        | "I hope to…" → Hope, AR; "love", "early", "paradise", "liberty", "commerce", "friendly", "bath" | A one-word, small-population name needs a cue: a preposition ("in/near/to"), a state, or a capital letter. Big cities (pop > 100k) need none |
| A4  | M   | First names are read as cities                     | "my friend Jackson…" → Jackson, MS                                                              | Same cue rule as A3; "my friend X" / "X said" lower the score                                                                                |
| A5  | H   | No city nicknames                                  | nyc, la, sf, philly, vegas, nola, dc, "st. louis", miami-dade → silent                          | Alias table in `data/` (nickname → path), plus "st." → saint                                                                                 |
| A6  | M   | Typos inside multi-word names                      | "new yrok", "sna francisco", "las vegs nv" → silent or state only                               | Fuzzy-match each word of 2–3 word candidates against multi-word names (not only single words)                                                |
| A7  | M   | State only, with the city silently dropped         | "san jos ca" → CA                                                                               | When the result is only a state but the text has an unmatched name next to it, try A6 first                                                  |
| A8  | L   | "washington dc" → WA state                         |                                                                                                 | Covered by A5 (dc alias)                                                                                                                     |
| A9  | L   | Bare "pasadena" → TX, not CA                       |                                                                                                 | Accept (population rule), or let the learned picks fix it                                                                                    |
| A10 | L   | Unknown neighborhood falls to a wrong city         | "mission district sf" → Mission, TX                                                             | Covered by A5 + A3                                                                                                                           |

## B. Mind changes and lists

| ID  | Sev | Problem                                         | Example → actual                                                         | Proposed fix                                                                                                    |
| --- | --- | ----------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| B1  | H   | "instead of" / "not" ignored: later always wins | "denver instead of boulder" → Boulder; "seattle not portland" → Portland | A place right after "not / instead of / rather than / forget / except" is excluded (struck), whatever the order |
| B2  | H   | "or" between types replaces                     | "condo or townhouse" → townhouse only                                    | Filters joined by "or / and / ," merge (propertyTypes union); only a correction cue replaces                    |
| B3  | M   | ", or maybe" read as a correction               | "dallas, or maybe houston" → Houston only                                | Treat "or maybe" as a list joiner                                                                               |
| B4  | M   | Bare corrections of a value                     | "under 500k, ok make it 600k", "under 300k, no 400k" → old value kept    | A bare amount after a correction cue ("no", "make it", "actually") replaces the last filter of the same kind    |
| B5  | L   | "no just dallas" does not strike Austin         | "austin or dallas, no just dallas"                                       | "just / only X" after a correction keeps only X                                                                 |

## C. Filters

| ID  | Sev | Problem                                | Example → actual                                                                                         | Proposed fix                                            |
| --- | --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| C1  | M   | Word numbers                           | "three bedrooms", "two baths" → nothing                                                                  | Map one…ten to digits before parsing                    |
| C2  | M   | "3/2" bed/bath                         | → nothing                                                                                                | Read `N/M` before a place or after "home" as bed/bath   |
| C3  | M   | Ranges with "to" or a shared suffix    | "300-400k", "between 300 and 400k", "$300k to $500k", "350 to 450k", "2 to 3 bedrooms" → nothing / wrong | Range parser for `A (-                                  | to  | and) B[k | m]`, the suffix applying to both |
| C4  | M   | Typo-tolerant unit and range words     | "bedrms", "bedrom", "bathrom", "undr", "rnet" → nothing                                                  | Add unit and range words to the fuzzy vocabulary        |
| C5  | M   | Glued unit then number                 | "2 bed2 bath" → nothing                                                                                  | Split letter→digit boundaries in tokens                 |
| C6  | M   | "or less" / "or under" after an amount | "500 thousand or less" → nothing                                                                         | Postfix max: "or less", "or under", "tops"              |
| C7  | M   | "half a million", "around 600k"        | budget intent fires, no price                                                                            | Word amounts; "around X" → maxPrice X × 1.1 (to decide) |
| C8  | M   | "rent under 2000" has no rental status | → maxPrice only                                                                                          | "rent" next to a price → FOR_RENT                       |
| C9  | L   | Missing phrasings                      | "single-family", "openhouse", "newer build", "new-construction"                                          | Hyphen = space (see D1); add one-word forms             |

## D. Text normalisation

| ID  | Sev | Problem                                            | Example → actual                                                  | Proposed fix                                                               |
| --- | --- | -------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| D1  | M   | Hyphens, dots, slashes, repeated commas glue words | "condo-in-austin", "austin.tx", URL slugs, "austin,,,tx" → silent | Split on `- . / _` (except inside numbers and "st."), collapse punctuation |
| D2  | L   | Glued number + word                                | "500kaustin" → silent                                             | Split digit→letter boundaries                                              |
| D3  | L   | Full-width text                                    | "ＡＵＳＴＩＮ" → silent                                           | `normalize('NFKC')` first                                                  |
| D4  | L   | "austin/round rock" strikes Austin                 |                                                                   | "/" is a list joiner                                                       |

## E. Intents

| ID  | Sev | Problem                                 | Example → actual                                        | Proposed fix                                                                             |
| --- | --- | --------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| E1  | H   | Negation flips intent                   | "nothing too expensive" → luxury                        | "not / nothing too / never" before an intent word flips it (luxury ↔ budget) or drops it |
| E2  | L   | Missing intents                         | safe, beach, pet friendly, retirement, first-time buyer | Add as reference-only intents (no URL field)                                             |
| E3  | L   | "fixer upper bargain" gives two intents | distressed + deal                                       | Accept                                                                                   |

## Probably wrong expectations (no change suggested)

- "houses" → single family; "apartment" → condo; "studio" → 0 beds.
- "between 300k and 500k, actually up to 450k" → 300k–450k (min kept).
- Bare "san mateo" → the county (bigger); "city san mateo" picks the city.

## Fixed (want score, 2026-12-07)

B1, B2, B3, E1 ("too expensive" → budget) and the like / dislike / prefer patterns. Monkey suite: 267 → 285 of 374.

## Fixed (high items, 2026-12-07)

A1, A2, A3, A4, A5 (+A8, most of A10). Monkey suite: 285 → 310 of 374. Left on purpose: "la" (Louisiana code), "pasadena" → TX (A9), "austin my friend recommended" → Austin (a real city). Hyphenated names wait for D1.

## Fixed (medium items, 2026-12-07)

D1, C1–C9, A6/A7, B4. Monkey suite: 310 → 347 of 374. Two expectations updated: "2000 a month rent" and "budget around half million" now carry the price too (C7/C8 by design). Left: "new yrok" / "saan mateo" resolve the name but pick the state / county (same as the correct spelling); "house" → Single Family and "studio" → 0 beds are expectation questions; glued words ("500kaustin"), full-width text, "austin/round rock" keeps only one.

## Suggested order

1. H items: A1, A2, A3 (+A4), A5, B1, B2, E1.
2. M items: C1–C8, D1, A6/A7, B3, B4.
3. L items.

Every fixed case becomes a row in `test/fixtures/geoCanvasFilters.js` or the sentence tests.
