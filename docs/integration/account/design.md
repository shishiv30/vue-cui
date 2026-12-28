# Account: design

| Doc      | Build | Owner                                 | Depends on                    | Updated    |
| -------- | ----- | ------------------------------------- | ----------------------------- | ---------- |
| approved | doing | application-developer, ui-ux-designer | [requirement](requirement.md) | 2026-12-27 |

## Built

Built, not tested against the real service. Contract and points to confirm: [docs/api/user.md](../../api/user.md).

- Routes: `server/routes/api.account.ts` (`/api/user/*`, `/api/me`, `/api/profile/*`), `server/routes/api.saved.ts` (favorites, saved searches). Adapter `server/soa/user/`.
- Every POST: `guard()`; every answer `private, no-store`. Login: new session id, workflows move along.
- A code or sign-in link finishes only in the session that asked.
- A phone changes only by a code texted to the new number (dialog and `/account`).
- Change password = an email with a link, to the session's address (`/account` has one button).
- The id of an account that waits for activation stays in the session, for "Send activation email".
- Favorites: ids for every heart; listings for the first 24, loaded from the property service.
- Waits: Google, favorite listings past 24.

## Email links

The link hosts are set in the user service: `email.sendwithus.activation.url` must be `{site}/?active=` and `email.sendwithus.resetpassword.url` must be `{site}/?reset=`. The service's current paths `/activate_account/?token=` and `/set_password/?token=` are also accepted: only the host must be our site when our app replaces the current one.

| Link                                   | What the page does                                                                                         |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `{site}/?reset=TOKEN`                  | Opens "new password"; the user submits; stays on the page                                                  |
| `{site}/?active=TOKEN&returnUrl=/path` | Opens "set your password"; submit activates and signs in; then name and phone (optional); then `returnUrl` |
| `{site}/?token=TOKEN`                  | Sign-in link; one click signs in                                                                           |

Nothing is sent on page load, so an email scanner cannot use a token up. The server answers a page request with `token`, `reset` or `active` by a 302 that moves them (and `returnUrl`) into the `#hash` (`server/middleware/linkToken.ts`); the page removes them from the address bar. `returnUrl` only leads to this site (`getReturnPathByUrl`, `helpers/url.ts`).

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

One dialog for sign-in and sign-up, email first. It is **not** a workflow: it is short, and a password must never enter saved workflow answers. Steps are CSS state classes (`sign-in-<step>`).

| Step                      | Shows                                                                                                      | Next                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `email`                   | Email, "Next"                                                                                              | `auth`, `signup` or `activate` |
| `auth`                    | Email with "Change"; a radio with the methods the account has (password, email code, text code); one field | signed in                      |
| `signup`                  | "No account for <email> yet", "Create account"                                                             | `sent`                         |
| `activate`                | "Send activation email"                                                                                    | `sent`                         |
| `sent`                    | "Check your email", "Send again" (activation only)                                                         | -                              |
| `setPassword`             | From `?active=`: new password                                                                              | `profile`                      |
| `profile`                 | First name, last name, phone, all optional; "Save", "Skip"                                                 | `phoneCode` or done            |
| `phoneCode`               | Code; "Send again", "Skip"                                                                                 | done                           |
| `forgot`, `reset`, `link` | Reset mail, new password, sign-in link                                                                     | -                              |

- Default method: password, else email code, else text code. A code is sent when its method is first shown, once per email; "Send again" sends another.
- After activation the user is signed in while the dialog is open; the waiting action runs when the profile step is saved, skipped or closed.
- Code field: one input, `autocomplete="one-time-code"`, submits when complete.
- Form style: `.form` + `.input`, label above.
- `v-dialog` opens only from a click, so the dialog calls `showModal()` when the store asks for it.

## Google and an existing email

The server checks the Google token itself, then asks the user service. If the email already has a password account, the safe default is: prove ownership first (password or code), then connect. Final rule at kickoff.

## Favorites

`Article` already has a heart and a `toggle` event. No new component. The page calls the store; the store calls `/api/favorite/*`. Signed out: open the dialog, then finish the action.

## Saved searches

A button in the search toolbar saves a name and our page URL. `server/soa/user/map.ts` turns the URL filter into upstream criteria. Signed-in users only.
