# Workflow: build guide

| Doc      | Build | Owner                                      | Depends on       | Updated    |
| -------- | ----- | ------------------------------------------ | ---------------- | ---------- |
| approved | doing | component-developer, application-developer | API-01 to API-04 | 2026-12-24 |

## Files

| File                                         | Job                                                  |
| -------------------------------------------- | ---------------------------------------------------- |
| `helpers/workflow.ts`                        | Types, moving logic, definition check. Pure          |
| `data/workflows/<id>.json`                   | Definitions                                          |
| `client/src/pages/Workflow.vue`              | Host: header, footer, which flow                     |
| `client/src/pages/WorkflowRun.vue`           | Running flow: the step, actions, animation           |
| `client/src/pages/useWorkflow.ts`            | Vue state, URL, saving                               |
| `client/src/pages/workflows/<id>.ts`         | Components, rules and submit actions of one workflow |
| `client/src/components/WorkflowProgress.vue` | Library component, with model, story and SCSS        |
| `server/routes/api.workflow.ts`              | get, save, clear                                     |
| `server/utils/workflowDefinition.ts`         | `data/workflows/<id>.json` by id                     |
| `server/utils/workflowStore.ts`              | Session store, or `soa.workflow`                     |

```ts
const { state, busy, error, next, back, goTo, reset } = useWorkflow(definition, {
	comps,
	rules,
	submits,
});
```

Vue reactivity replaces `subscribe()`. Saving is automatic, so `save()` and `restore()` are not public. Navigator, resolver, context and persistence are parts of these files, not own classes.

## Tasks

| Task  | Do                                                              | Check                                                 |
| ----- | --------------------------------------------------------------- | ----------------------------------------------------- |
| WF-01 | `helpers/workflow.ts`                                           | Tests for every row in [navigation.md](navigation.md) |
| WF-02 | Definition check in `npm test`                                  | A broken JSON fails                                   |
| WF-03 | Store and `/api/workflow/*`                                     | 409, expiry, size cap, unknown step                   |
| WF-04 | `useWorkflow`: URL, save, restore, two tabs                     | AC3, AC4, AC6                                         |
| WF-05 | `Workflow.vue` and step contract                                | AC5; focus and keyboard                               |
| WF-06 | `WorkflowProgress`                                              | Story: interactive, read-only, unknown total          |
| WF-07 | Animation and the design-rule exception                         | Human check in [ui.md](ui.md)                         |
| WF-08 | "Fix first" list in [ui.md](ui.md)                              | Keyboard test; stories                                |
| WF-09 | Demo: sample valuation with mock data, plus a second small JSON | All acceptance criteria                               |
| WF-10 | SOA store. Only when an SOA offers it                           | Same tests as WF-03                                   |

WF-01, WF-06 and WF-08 can start at once: they need nothing from the server.

## Add a new workflow

1. Write `data/workflows/<id>.json`.
2. Reuse step components, or write new ones with the step contract.
3. Register components, rules and submit actions in `client/src/pages/workflows/<id>.ts`.
4. Add the page route.
5. Run `npm test`: the definition check covers the new file.
