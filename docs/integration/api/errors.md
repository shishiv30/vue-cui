# Browser API: errors

| Doc      | Build | Owner                 | Depends on                  | Updated    |
| -------- | ----- | --------------------- | --------------------------- | ---------- |
| approved | doing | application-developer | [principles](principles.md) | 2026-12-24 |

## Shape

```json
{ "error": { "code": "wrong_login", "requestId": "…", "fields": { "email": "invalid" } } }
```

- `code`: stable, from the table. The browser picks the text to show.
- `requestId`: matches the server log line.
- `fields`: only for `invalid_input`.
- No upstream text, status or stack, ever.

## Codes

| Code             | HTTP | Meaning                            | What the user sees                   |
| ---------------- | ---- | ---------------------------------- | ------------------------------------ |
| `invalid_input`  | 400  | A field is missing or wrong        | Error at the field                   |
| `code_wrong`     | 400  | The one-time code does not match   | "That code is not right."            |
| `code_expired`   | 400  | Code or link is too old            | "This code expired. Send a new one." |
| `wrong_login`    | 401  | Email or password is wrong         | One text for both                    |
| `login_required` | 401  | No session                         | Open the sign-in dialog              |
| `not_allowed`    | 403  | Not permitted, or bad origin       | "You can't do that."                 |
| `not_found`      | 404  | No such item                       | Empty state                          |
| `not_activated`  | 403  | The account waits for activation   | "Check your email", send again       |
| `already_exists` | 409  | Account or item exists             | Offer to sign in                     |
| `use_google`     | 409  | The account signs in with Google   | "Use Google to sign in."             |
| `conflict`       | 409  | A newer save exists (other tab)    | Reload the newest                    |
| `too_many`       | 429  | Rate limit                         | "Too many tries. Wait a moment."     |
| `server_error`   | 500  | Our bug                            | "Something went wrong."              |
| `unavailable`    | 503  | Upstream is down or not configured | "Not available now. Try again soon." |

Add a code only when the user must see or do something different.

`use_google` tells a stranger that the account exists. Return it only after a failed password login where the upstream says so, and count it against the rate limit. Confirm at account kickoff.

## Mapping

`server/soa/errors.ts` is the only place that reads upstream statuses and codes. Unknown upstream error -> `unavailable`, plus a log line with the upstream status.
