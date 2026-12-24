# Workflow: JSON definition

| Doc      | Build | Owner               | Depends on                    | Updated    |
| -------- | ----- | ------------------- | ----------------------------- | ---------- |
| approved | doing | component-developer | [requirement](requirement.md) | 2026-12-24 |

## Three separate things

| Name       | What                                | Changes      |
| ---------- | ----------------------------------- | ------------ |
| Definition | The JSON: steps and paths           | At release   |
| Answers    | What the user entered, by step id   | At each step |
| State      | Where the user is, plus the answers | At each step |

## Example

The steps are samples. The real valuation steps are decided when that project starts.

```json
{
	"id": "valuation",
	"version": 1,
	"start": "address",
	"steps": {
		"address": {
			"title": "Where is your home?",
			"comp": "AddressStep",
			"data": { "placeholder": "Street address" },
			"resets": ["house", "condo"],
			"next": {
				"rule": "homeType",
				"to": { "house": "house", "condo": "condo" },
				"else": "house"
			}
		},
		"house": { "title": "About the house", "comp": "HouseStep", "next": "contact" },
		"condo": { "title": "About the condo", "comp": "CondoStep", "next": "contact" },
		"contact": {
			"title": "How can we reach you?",
			"comp": "LeadStep",
			"submit": "sendLead",
			"next": "result"
		},
		"result": { "title": "Your estimate", "comp": "ValueStep" }
	}
}
```

## Step fields

| Field      | Need | Meaning                                                     |
| ---------- | ---- | ----------------------------------------------------------- |
| `title`    | yes  | Heading and progress label                                  |
| `comp`     | yes  | Name in the component registry                              |
| `data`     | no   | Content and options for the component. No user data         |
| `next`     | no   | Step id, or a rule. Missing means the last step             |
| `back`     | no   | `false` blocks Back. Default: allowed                       |
| `confirm`  | no   | Text of a question asked before Next                        |
| `submit`   | no   | Name of an action that sends something. Runs once           |
| `resets`   | no   | Step ids whose answers are deleted when this answer changes |
| `optional` | no   | `true` lets the user skip                                   |

Compared with the outside plan:

- `revert` is `back`. Plainer word.
- `continue` is gone. Whether the user may go on depends on the answer, so the step component decides: it sends `next` only when its input is valid.
- `id` inside a step is gone. The key already is the id.

## Rules, not code in JSON

`next.rule` names a function. The function returns a key of `to`. It may be async and call our API. So fixed, conditional and dynamic paths need only two forms.

```ts
type Rule = (answers: Answers) => string | Promise<string>;
```

- No expressions or JavaScript text in JSON. No `eval`.
- Every possible target is written in `to` and `else`. A test can check the whole map.
- An unknown key uses `else`. No `else`: show an error and stay on the step.

## Checks (run in `npm test` for every definition)

Every target exists. Every step can be reached. Every `comp`, `rule` and `submit` is registered. At least one last step exists.

## State

```ts
type WorkflowState = {
	id: string;
	version: number;
	runId: string; // new for each start, used to send things only once
	step: string;
	path: string[]; // the real route so far
	answers: Record<string, unknown>; // by step id
	lock: number; // Back cannot go before this index
	revision: number; // set by the server at each save
	done: boolean;
};
```

There is no separate `history`: `path` is the history.

## Versions

Raise `version` when steps or answers change. When saved state has another version, replay the saved answers from `start` and stop at the first step that is new, missing or invalid. Replay never runs `submit`. If something was already sent (`lock` > 0), keep the old result if it can be shown, otherwise offer a new start.
