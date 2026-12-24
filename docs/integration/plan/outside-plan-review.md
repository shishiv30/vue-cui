# Review of the outside plan

| Doc      | Build | Owner           | Depends on | Updated    |
| -------- | ----- | --------------- | ---------- | ---------- |
| approved | n/a   | docs-maintainer | —          | 2026-12-23 |

A plan written without knowledge of this repo. Reviewed on 2026-12-23 by application-developer, component-developer and ui-ux-designer against the code and our rules.

**Verdict:** the ideas about workflows are good. The size and the folder plan do not fit. We take the behavior and build it smaller.

## Take

| Idea                                                               | Note                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------------- |
| Config-driven workflow in JSON                                     | Core of [workflow/](../workflow/requirement.md)          |
| Rules by registered name, no code in JSON                          | As proposed                                              |
| Definition, answers and state kept apart                           | As proposed                                              |
| Back keeps data; a new path drops the old one                      | Made exact in [navigation.md](../workflow/navigation.md) |
| Sent things are not undone by Back                                 | `submit` and `lock`                                      |
| Little in the URL, data on the server                              | Even less: only the step id                              |
| Progress as its own component, with read-only mode                 | As proposed                                              |
| No simple "index / total" percentage                               | As proposed                                              |
| Loops, meeting branches, async steps, resume after login, versions | All five are in the design                               |
| Demo before business apps                                          | WF-09                                                    |

## Change

| Idea                                    | Ours                              | Why                                                               |
| --------------------------------------- | --------------------------------- | ----------------------------------------------------------------- |
| Start with the engine                   | Start with the SOA folder and API | Login, leads and estimates need them; it is the user's first task |
| `/api/v1/auth/signin`, `/auth/otp/send` | `/api/login`, `/api/code/send`    | Plain words; no version for one client                            |
| JS measures heights                     | CSS `grid-template-rows`          | Charter §2; the user agreed                                       |
| `revert`                                | `back`                            | Plainer                                                           |
| 9 interfaces, 8 folders                 | 1 pure file, 1 composable, 1 host | Charter §1 and §10                                                |
| Session id in the URL                   | Cookie                            | A link would open private answers                                 |
| Percentage of the path                  | Step count, total only when known | It would jump backward                                            |

## Drop

| Idea                                               | Why                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------- |
| `/auth/refresh`                                    | We use a session cookie, no browser tokens                                |
| `/auth/users/initialize`                           | The server creates the user during login. A browser call could be skipped |
| `/auth/accounts/link`                              | Part of Google login                                                      |
| `continue` field                                   | The step component knows if its input is valid                            |
| `platform/`, `applications/`, `workflows/` folders | Clash with our folder ownership                                           |
| `subscribe()`                                      | Vue already does it                                                       |
| New price range and favorite button                | They exist                                                                |
| React sample code                                  | We use Vue                                                                |

## Missing in that plan

It does not cover the user's main goal, SOA isolation, nor: CSRF, rate limits, first paint on the server, idempotent sending, private data in logs.

## Later

Apple login, video player, notification choices.
