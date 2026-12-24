## Built (server)

Built, not tested against the real service. Contract and points to confirm: [docs/api/user.md](../../api/user.md).

- Routes: `server/routes/api.account.ts` (sign in, password, code, profile), `server/routes/api.saved.ts` (favorites, saved searches). Adapter `server/soa/user/`.
- Every POST: `guard()`; every answer `private, no-store`. Login: new session id, workflows move along.
- A code or link finishes only in the session that asked. The link page is `/?token=...`: the UI must post it to `/api/code/link` (or `/api/password/reset`), remove it from the address bar and send no referrer.
- Waits: all UI, Google, password change (no known upstream call), favorite ids in page state.

# Account: build guide

| Doc      | Build | Owner                 | Depends on               | Updated    |
| -------- | ----- | --------------------- | ------------------------ | ---------- |
| approved | doing | application-developer | API-01 to API-04, SOA-05 | 2026-12-24 |

| Task   | Do                                                                         | Was   | Check                                         |
| ------ | -------------------------------------------------------------------------- | ----- | --------------------------------------------- |
| ACC-01 | Verify every upstream call with test accounts. Write `docs/api/user.md`    | DS-30 | Doc has real answers and error codes          |
| ACC-02 | Validation rules `password` and `code`; optional `user` in the page header | DS-31 | Stories and lib build pass                    |
| ACC-03 | `/api/me`, `/api/logout`, user on first paint                              | DS-33 | No email in page state                        |
| ACC-04 | Dialog with login and signup                                               | DS-34 | Wrong password vs outage show different text  |
| ACC-05 | Forgot, reset, change password                                             | DS-35 | Unknown email gives the same answer           |
| ACC-06 | Email code and link                                                        | DS-36 | Link from another session fails               |
| ACC-07 | SMS code                                                                   | DS-37 | Send limit works                              |
| ACC-08 | Google                                                                     | DS-38 | Server verifies the token                     |
| ACC-09 | Account page and profile                                                   | DS-39 | Signed out opens the dialog                   |
| ACC-10 | Favorites                                                                  | DS-40 | Heart is right on first paint                 |
| ACC-11 | Saved searches                                                             | DS-41 | Opens the same results                        |
| ACC-12 | Security review and user sign-off                                          | DS-47 | List in [api/security.md](../api/security.md) |

Order: ACC-01 to ACC-04 in line. Then ACC-05 to ACC-09 in any order. ACC-10 and ACC-11 after ACC-09.

**Blocked until the user gives:** stage test accounts (email inbox, SMS phone) and a Google client id. Values go in env files, never in chat or docs.

New package: `google-auth-library`. Its approval is still open from 2026-12-01.
