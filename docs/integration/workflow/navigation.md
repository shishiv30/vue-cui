# Workflow: moving between steps

| Doc      | Build | Owner               | Depends on                  | Updated    |
| -------- | ----- | ------------------- | --------------------------- | ---------- |
| approved | doing | component-developer | [definition](definition.md) | 2026-12-24 |

All of this is pure logic in one file, tested without a browser.

## Next

1. Busy? Ignore the click.
2. `confirm` set? Ask first.
3. Save the answer. If it changed, delete the answers of the steps in `resets`.
4. `submit` set? Run it. On success set `lock` to the next index. On failure stay and show the error.
5. Find the target from `next`. This runs **every time**, also when the answer is the same.
6. Target equals the next entry in `path`: move there, keep the rest.
7. Target is earlier in `path` (a loop) and not before `lock`: move there.
8. Otherwise: cut `path` after this step, add the target, and delete the answers of steps no longer in `path`.
9. Save the state.

Why step 6: fixing a typo in the address must not erase later answers when the path is the same.

## Everything else

| Event                         | Allowed when                                     | Result                                                      |
| ----------------------------- | ------------------------------------------------ | ----------------------------------------------------------- |
| Back                          | Not at `lock`, step `back` is not `false`        | Move one back. Keep path and answers. Cancel a running Next |
| Go to a step (progress click) | Step is **earlier** in `path`, not before `lock` | Move there                                                  |
| Jump forward                  | Never                                            | Only Next moves forward, so rules always run again          |
| Cancel at `confirm`           | —                                                | Stay                                                        |
| Next fails (network, rule)    | —                                                | Stay, keep the answer, show the error, allow retry          |
| Login in the middle           | —                                                | State moves to the new session. Stay on the step            |
| Start over                    | Always                                           | Delete state, new `runId`                                   |

## Example: A, B, C then a change in B

| Action                       | Step | Path  | Answers kept |
| ---------------------------- | ---- | ----- | ------------ |
| At C                         | C    | A B C | A B C        |
| Back                         | B    | A B C | A B C        |
| Change B, Next, rule gives D | D    | A B D | A B          |

## Special cases

- **Branches that meet:** both point at the same step id. Nothing special.
- **Loops:** allowed through a rule. The path gets no duplicate entry.
- **Repeated items** (three loans): one step holding a list, not a loop.
- **Late answers:** Back during a slow Next cancels it. A token on each run makes the engine ignore the late result. Back is blocked while a `submit` runs, because sending cannot be cancelled.

## Sending once

A `submit` action sends `runId` and the step id. The server remembers finished pairs and returns the earlier result for a repeat. If the upstream times out, the outcome is unknown: say so and let the user decide. Never retry automatically.
