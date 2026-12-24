# Account: requirement

| Doc      | Build | Owner                 | Depends on       | Updated    |
| -------- | ----- | --------------------- | ---------------- | ---------- |
| approved | doing | application-developer | API-01 to API-04 | 2026-12-24 |

Takes over the P3 account tickets (DS-30 to DS-41) of [REQ-20261201-demo-site](../../../notes/requirements/REQ-20261201-demo-site.md). That document keeps the upstream details.

## In scope

- [ ] R1 Sign up with email and password
- [ ] R2 Log in with email and password
- [ ] R3 Log in with a code by email, or by the link in that email
- [ ] R4 Log in with a code by SMS
- [ ] R5 Log in with Google
- [ ] R6 Forgot, reset and change password
- [ ] R7 Profile page
- [ ] R8 Favorites
- [ ] R9 Saved searches

A first Google or code login also creates the user record. The server does it in the same request. If that part fails, the login fails and says so; no half-made user is signed in.

## Later

- Apple login (user, 2026-12-23)
- Notification choices: no upstream endpoint is known
- Sign-up by phone only: the known SMS call needs an email

## Acceptance

- [ ] AC1 Every method ends in the same session shape and the same `GET /api/me`.
- [ ] AC2 The header shows the user on first paint, without a flash.
- [ ] AC3 An action that needs login (heart, save search) continues after login.
- [ ] AC4 All tests in [api/security.md](../api/security.md) pass.
- [ ] AC5 Swapping the user service changes only `server/soa/user/`.

## Decide at kickoff

See [open-questions](../plan/open-questions.md#account).
