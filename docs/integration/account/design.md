# Account: design

| Doc      | Build | Owner                                 | Depends on                    | Updated    |
| -------- | ----- | ------------------------------------- | ----------------------------- | ---------- |
| approved | doing | application-developer, ui-ux-designer | [requirement](requirement.md) | 2026-12-24 |

## Built (server)

Built, not tested against the real service. Contract and points to confirm: [docs/api/user.md](../../api/user.md).

- Routes: `server/routes/api.account.ts` (sign in, password, code, profile), `server/routes/api.saved.ts` (favorites, saved searches). Adapter `server/soa/user/`.
- Every POST: `guard()`; every answer `private, no-store`. Login: new session id, workflows move along.
- A code or link finishes only in the session that asked. The link page is `/?token=...`: the UI must post it to `/api/code/link` (or `/api/password/reset`), remove it from the address bar and send no referrer.
- Waits: all UI, Google, password change (no known upstream call), favorite ids in page state.

## Pieces

| Piece          | Where                          | Note                                                 |
| -------------- | ------------------------------ | ---------------------------------------------------- |
| Upstream calls | `server/soa/user/`             | Only place with upstream names                       |
| Routes         | `server/routes/api.account.ts` | Endpoints in [api/endpoints.md](../api/endpoints.md) |
| Dialog         | `client/src/pages/SignIn.vue`  | One `<dialog>` for the whole app                     |
| Account page   | `client/src/pages/Account.vue` | Profile, favorites, saved searches                   |
| State          | `client/src/store.ts`          | `user`, `favorites`, `signIn`                        |

The server session keeps `{ id, firstName, email }`. The browser gets `{ firstName }` and the favorite ids.

## Sign-in dialog

It is **not** a workflow. It is short, lives in a dialog, and a password must never enter saved workflow answers. Steps are CSS state classes, as designed before.

1. Google button, email field, "Continue".
2. Code or password, with a link to the other.
3. Done: the dialog closes and the first action continues.

Sign-up, forgot and reset are states of the same dialog. Email and reset links open the same dialog. SMS is offered after the email is known.

- Code field: one input, `autocomplete="one-time-code"`, submits when complete.
- Form style: `.form` + `.input`, label above.
- `v-dialog` opens only from a click, so the dialog calls `showModal()` when the store asks for it.

## Google and an existing email

The server checks the Google token itself, then asks the user service. If the email already has a password account, the safe default is: prove ownership first (password or code), then connect. Final rule at kickoff.

## Favorites

`Article` already has a heart and a `toggle` event. No new component. The page calls the store; the store calls `/api/favorite/*`. Signed out: open the dialog, then finish the action.

## Saved searches

A button in the search toolbar saves a name and our page URL. `server/soa/user/map.ts` turns the URL filter into upstream criteria. Signed-in users only.
