# Open questions

| Doc      | Build | Owner           | Depends on | Updated    |
| -------- | ----- | --------------- | ---------- | ---------- |
| approved | n/a   | docs-maintainer | —          | 2026-12-29 |

A question that can take its recommended answer takes it (decision 23). The rest wait for the thing named. "Team" = our default; the user can overrule it.

## Open

None.

## Waiting

Nothing to decide until the named thing is there.

| Question                                               | Waits for                                                                 |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| Same-domain check for public routes (SOA-02): when?    | A route that needs hiding. None today (decision 16)                       |
| Is a second SOA planned?                               | Its API document, from the user. The swap drill runs on a stub until then |
| Google login and its package                           | User: later (decision 26), ACC-08                                         |
| Which notification choices exist, and in which system? | An upstream endpoint. None is known                                       |
| How many proxies stand before Node?                    | User checks production, API-06. Then `/api/school/*` gets its limit       |
| Rates service: which host, does it accept our key?     | The host, from the user, APP-04                                           |

Business questions stay at each app's kickoff (decision 14, user): listed, not guessed. Platform questions wait for their key.

| Where                                                         | Waits for                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Lead](../apps/lead.md): partners, consent text               | The user: partner list, final text and its owner                         |
| [Valuation](../apps/valuation.md): steps and text             | The source project, from the user                                        |
| [Rates](../apps/rates.md): scope, legal text, lead form       | The rates host, then kickoff                                             |
| [Homeowner](../apps/homeowner.md): gRPC packages, claim steps | The start of APP-06                                                      |
| [Tracking](../platform/tracking.md): consent banner           | The GA id and a legal answer. No id: no GA script, nothing to consent to |
| [Experiments](../platform/experiments.md): first experiment   | The Split key and package                                                |

## Answered

| Question                                               | Answer                                                                                          | By               |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ---------------- |
| Position of any typed street address                   | Search its zip or city. No geocoder for now                                                     | Team, 2026-12-29 |
| Street in the browser POI pack                         | No. The server answers (`GET /api/geo/address`); built so                                       | Team, 2026-12-29 |
| School rows without merged NCES data                   | Keep                                                                                            | Team, 2026-12-29 |
| School ratings with no open source                     | Keep, frozen                                                                                    | Team, 2026-12-29 |
| Gyms, restaurants, cafes, grocery stores               | Leave out for now: the files grow a lot                                                         | Team, 2026-12-29 |
| How boundary files reach the server                    | A read-only folder mount (`docker-compose.yml`), read when needed; state shapes are in the repo | User, 2026-12-24 |
| Google email matches an existing account               | Prove ownership first. Applies when ACC-08 starts                                               | Team, 2026-12-29 |
| Default after email                                    | Password, as built with decision 33. Codes are one click away                                   | Team, 2026-12-29 |
| Show "use Google" after a failed password              | Yes, rate limited. Applies when ACC-08 starts                                                   | Team, 2026-12-29 |
| Unfinished contact details                             | Kept 1 day; built so (`workflowStore.ts`)                                                       | Team, 2026-12-29 |
| Guest and saved answers after login, with an SOA store | Newest wins. Applies when WF-10 starts                                                          | Team, 2026-12-29 |
| Test accounts                                          | The user tests by hand, may give accounts later                                                 | User, 2026-12-24 |
| Shared session store                                   | Not now. One server, sessions in memory                                                         | User, 2026-12-24 |
| Value service forbids showing its value                | Not used. We compute our own estimate in the browser                                            | User, 2026-12-24 |
