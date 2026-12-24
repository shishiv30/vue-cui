# Workflow: requirement

| Doc      | Build | Owner                                      | Depends on | Updated    |
| -------- | ----- | ------------------------------------------ | ---------- | ---------- |
| approved | doing | component-developer, application-developer | —          | 2026-12-24 |

Build a multi-step process from a JSON config, instead of coding each page.

## Rules

- [ ] R1 A workflow is one JSON object. Each key in `steps` is a step id.
- [ ] R2 A step says which component to show (`comp`), its content (`data`) and where to go (`next`).
- [ ] R3 `next` can be fixed, depend on answers, or come from a server call.
- [ ] R4 Back keeps the answers. A changed answer can change the path; the old path is dropped.
- [ ] R5 Every Next and Back is saved. Refresh and reopen continue at the right step.
- [ ] R6 Default storage: the browser's session cookie and our server. If the SOA offers storage, use it through the same `/api/workflow/save` and `/api/workflow/get` (user, 2026-12-23).
- [ ] R7 Steps change with a CSS animation, including height (user, 2026-12-23).
- [ ] R8 The progress component also works alone, read-only, to show a status.
- [ ] R9 A new step needs a component, a registry line and JSON. The engine does not change.

## Who uses it

| Process                | Uses the engine                       | Why                                 |
| ---------------------- | ------------------------------------- | ----------------------------------- |
| Home valuation         | Yes, first                            | Branches, server calls, resume      |
| Mortgage rate estimate | Yes                                   | Several steps                       |
| Lead form              | As a step inside a workflow, or alone | One form                            |
| Sign-in                | No                                    | Dialog; passwords must not be saved |
| Claim home             | Decide at kickoff                     | May be too short                    |

## Out of scope

A visual editor, running workflows on the server, workflows written by non-developers, parallel steps, undo of things already sent.

## Acceptance

- [ ] AC1 Changing an answer changes the branch.
- [ ] AC2 Back, change, Next: the old branch and its answers are gone.
- [ ] AC3 Refresh, close and reopen: same step, same answers.
- [ ] AC4 Browser Back and Forward match the on-screen buttons.
- [ ] AC5 A double click on Next moves once and sends once.
- [ ] AC6 Two tabs never silently overwrite each other.
- [ ] AC7 A sent lead is never sent again by Back or refresh.
- [ ] AC8 Progress works read-only without a workflow.
- [ ] AC9 The same engine runs two different JSON files.
