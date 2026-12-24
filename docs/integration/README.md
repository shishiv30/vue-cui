# System integration project

Connect the site to an SOA behind one simple API, then build login, workflows and business apps on it.

**Current stage: code started. Done tasks are in the [roadmap](plan/roadmap.md); apps, login and SOA swap drill are still open.** Started 2026-12-23.

## Status

Every document starts with a status table. It has two separate values.

| Doc        | Meaning                         |
| ---------- | ------------------------------- |
| `draft`    | Being written                   |
| `review`   | Complete, waits for the user    |
| `approved` | The user agreed. Code may start |

| Build and tasks | Meaning                                |
| --------------- | -------------------------------------- |
| `todo`          | Not started                            |
| `doing`         | In progress                            |
| `blocked`       | Waits for something outside the team   |
| `done`          | Built, checks pass, waits for the user |
| `accepted`      | The user checked it and signed off     |
| `later`         | Not in this project now                |
| `n/a`           | Nothing to build                       |

Rules:

1. Only the **user** sets `approved` and `accepted`.
2. `done` needs proof: every acceptance box ticked, tests pass.
3. Task status lives only in the [roadmap](plan/roadmap.md).
4. A document's Build value follows its tasks: `doing` when one has started, `done` when all are done.
5. Change a document's status in the document **and** in the board below, in the same commit. Update its date.

## Board

| Document                                                  | Doc      | Build   |
| --------------------------------------------------------- | -------- | ------- |
| [Roadmap](plan/roadmap.md)                                | approved | doing   |
| [Decisions](plan/decisions.md)                            | approved | n/a     |
| [Open questions](plan/open-questions.md)                  | approved | n/a     |
| [Review of the outside plan](plan/outside-plan-review.md) | approved | n/a     |
| [SOA isolation: requirement](soa/requirement.md)          | approved | doing   |
| [SOA isolation: design](soa/design.md)                    | approved | doing   |
| [SOA config](soa/config.md)                               | approved | done    |
| [SOA inventory: what leaks today](soa/inventory.md)       | approved | n/a     |
| [SOA isolation: build guide](soa/guide.md)                | approved | doing   |
| [How to connect a new SOA](soa/new-soa-guide.md)          | approved | todo    |
| [Links and filters: standard](links/standard.md)          | approved | done    |
| [Links and filters: build guide](links/guide.md)          | approved | done    |
| [Geo model: design](geo/design.md)                        | review   | done    |
| [Geo model: build guide](geo/guide.md)                    | review   | done    |
| [Geo reference: APIs and functions](geo/reference.md)     | review   | done    |
| [Browser API: principles](api/principles.md)              | approved | doing   |
| [Browser API: endpoints](api/endpoints.md)                | approved | doing   |
| [Browser API: errors](api/errors.md)                      | approved | doing   |
| [Browser API: security](api/security.md)                  | approved | doing   |
| [Browser API: build guide](api/guide.md)                  | approved | doing   |
| [Account: requirement](account/requirement.md)            | approved | doing   |
| [Account: design](account/design.md)                      | approved | doing   |
| [Account: build guide](account/guide.md)                  | approved | doing   |
| [Workflow: requirement](workflow/requirement.md)          | approved | doing   |
| [Workflow: JSON definition](workflow/definition.md)       | approved | doing   |
| [Workflow: moving between steps](workflow/navigation.md)  | approved | doing   |
| [Workflow: saving and restoring](workflow/storage.md)     | approved | doing   |
| [Workflow: screen, progress, animation](workflow/ui.md)   | approved | doing   |
| [Workflow: build guide](workflow/guide.md)                | approved | doing   |
| [Common components: plan](components/plan.md)             | approved | doing   |
| [App: lead](apps/lead.md)                                 | approved | todo    |
| [App: home valuation](apps/valuation.md)                  | approved | todo    |
| [App: mortgage rate estimate](apps/rates.md)              | approved | blocked |
| [App: claim home and owner page](apps/homeowner.md)       | approved | todo    |
| [Third-party providers](platform/providers.md)            | approved | todo    |
| [Tracking](platform/tracking.md)                          | approved | doing   |
| [Experiments (A/B tests)](platform/experiments.md)        | approved | todo    |

## Where to start

- **User:** [review of the outside plan](plan/outside-plan-review.md), [decisions](plan/decisions.md), [open questions](plan/open-questions.md).
- **Server developer:** [SOA design](soa/design.md), [SOA guide](soa/guide.md), [API principles](api/principles.md).
- **Links and geo:** [link standard](links/standard.md), [geo design](geo/design.md).
- **UI developer:** [workflow definition](workflow/definition.md), [workflow guide](workflow/guide.md).
- **Connecting another SOA:** [new SOA guide](soa/new-soa-guide.md).

## Writing rules

English only. No brand names, hosts or local paths; env names only. Business details that are not decided go to "Decide at kickoff", never into the design as facts.
