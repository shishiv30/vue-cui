# Account: design

| Doc      | Build | Owner                                 | Depends on                    | Updated    |
| -------- | ----- | ------------------------------------- | ----------------------------- | ---------- |
| approved | doing | application-developer, ui-ux-designer | [requirement](requirement.md) | 2026-12-28 |

## Built

Built, not tested against the real service. Contract and points to confirm: [docs/api/user.md](../../api/user.md).

- Routes: `server/routes/api.account.ts` (`/api/user/*`, `/api/me`, `/api/profile/*`), `server/routes/api.saved.ts` (favorites, saved searches). Adapter `server/soa/user/`.
- Every POST: `guard()`; every answer `private, no-store`. Login: new session id, workflows move along.
- A code finishes only in the session that asked. A sign-in link works in any browser.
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
| `{site}/?token=TOKEN`                  | Sign-in link: signs in on page load; one click when a user is already signed in                            |

The server answers a page request with `token`, `reset` or `active` by a 302 that moves them (and `returnUrl`) into the `#hash` (`server/middleware/linkToken.ts`); the page removes them from the address bar at once, and the other query values stay. `returnUrl` is followed after activation only, and only on this site (`getReturnPathByUrl`, `helpers/url.ts`).

- `reset` and `active`: nothing is sent until the user submits.
- `token`, nobody signed in: the page sends it at once ("Signing you in..."). A dead link says so and offers "Back to sign in".
- `token`, a user signed in: one click, so a link from someone else cannot switch the account unseen.

Trade-offs of the sign-in link:

- The page's script uses the token on load. A mail scanner that runs scripts could use it up.
- It works in any browser: whoever has the link can sign in. A person who is not signed in can also be signed in to the sender's account by a link sent to them.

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

| Step                      | Shows                                                                                                             | Next                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `email`                   | Email, "Next"; a new email is signed up at once, no question                                                      | `auth`, `activate` or `sent` |
| `auth`                    | Email with "Change"; a radio with the methods the account has (password, email code, text code); one field        | signed in                    |
| `activate`                | "Send activation email"                                                                                           | `sent`                       |
| `sent`                    | "Check your email", "Send again" (activation only)                                                                | -                            |
| `setPassword`             | From `?active=`: new password                                                                                     | `profile`                    |
| `profile`                 | First name (filled with the name the service made from the email), last name, phone, all optional; "Save", "Skip" | `phoneCode` or done          |
| `phoneCode`               | Code with "Send again"; "Skip"                                                                                    | done                         |
| `forgot`, `reset`, `link` | Reset mail, new password, sign-in link                                                                            | -                            |

- Default method: password, else email code, else text code. A code is sent when its method is first shown, once per email; "Send again" sends another.
- Sign-up that fails, also with "already exists", stays on `email` with the error. It is never retried through the email check.
- After activation the user is signed in while the dialog is open; the waiting action runs when the profile step is saved, skipped or closed.
- Code field: `Passcode.vue` in the dialog and on `/account`; it draws "Send again". In the dialog it submits when complete.
- Form style: `.form` + `.input`, label above.
- `v-dialog` opens only from a click, so the dialog calls `showModal()` when the store asks for it.

## Send lock

After a send, "Send again" is locked for 60 s (`client/src/utils/sendLock.ts`, `localStorage`).

| Code                       | Lock key        |
| -------------------------- | --------------- |
| Phone (`profile`, account) | the 10 digits   |
| Sign-in by email           | the email       |
| Sign-in by text            | `<email>:phone` |

- A locked key sends nothing: the code field opens with "A code was already sent".
- The lock starts with a send, and with a `too_many` answer to a send. A verified code clears it.
- `localStorage` covers one browser. Other devices are held back by the service's own 60 s wait.

## Google and an existing email

The server checks the Google token itself, then asks the user service. If the email already has a password account, the safe default is: prove ownership first (password or code), then connect. Final rule at kickoff.

## Favorites

`Article` already has a heart and a `toggle` event. No new component. The page calls the store; the store calls `/api/favorite/*`. Signed out: open the dialog, then finish the action.

## Saved searches

A button in the search toolbar saves a name and our page URL. `server/soa/user/map.ts` turns the URL filter into upstream criteria. Signed-in users only.
