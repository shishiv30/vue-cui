# Experiments (A/B tests)

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | todo  | application-developer | PLT-02     | 2026-12-23 |

Use the existing `add-feature-flag` skill. No own system for groups or results.

- The **server** asks Split for the treatment, once per request, and puts it in the page state. First HTML and browser agree, so nothing flickers.
- Components never know about a flag. They get a different `model`.
- A workflow test is two definitions (`valuation`, `valuation-b`). The server picks one at the start; a running workflow keeps its definition.
- Results come from tracking events that carry the treatment.
- If Split is down, everyone gets the default.

## Tasks

| Task   | Do                                  | Check                                                  |
| ------ | ----------------------------------- | ------------------------------------------------------ |
| PLT-04 | Server adapter and page-state field | Split down -> default; same HTML in server and browser |

## Decide at kickoff

- [ ] First experiment and its measure
- [ ] Split key and environment
