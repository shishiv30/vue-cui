# Browser API: security

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | doing | application-developer | —          | 2026-12-24 |

Carries over the reviewed security list of [REQ-20261201-demo-site §16](../../../notes/requirements/REQ-20261201-demo-site.md). Everything here is done **before** login ships.

## Session, not tokens

The browser holds one session cookie. No access token, no refresh token, nothing in `localStorage`. So the outside plan's `/auth/refresh` is not needed.

| Item         | Today                                                    | Needed                                                                         |
| ------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Cookie flags | `secure` in production only                              | `httpOnly`, `sameSite: lax`, `secure` in stage and production                  |
| Login        | —                                                        | `session.regenerate`, then copy `history`, `landingUrl` and the workflow state |
| Logout       | —                                                        | `session.destroy`                                                              |
| Store        | In memory, 1 day, max 10,000, one server                 | Shared store before production with more than one server                       |
| Bots         | Every visitor gets a session (`saveUninitialized: true`) | Do not create sessions for bots: they can push out real users                  |

## Every `POST`

- [ ] `Content-Type: application/json` required
- [ ] `Origin` on our allow-list
- [ ] Body size cap
- [ ] Known fields only; ids checked before they enter an upstream path
- [ ] Rate limit: email check, login, sign-up, code send, code verify, forgot, phone, lead, track

## Public routes

Today no route needs hiding (user, 2026-12-23). A same-domain check may come later (SOA-02). It stops other websites, not scripts: a script can fake `Origin`. Rate limits cover that.

## Account rules

- Same answer for known and unknown email on "forgot" and "send code".
- Return links are built from config, never from the `Host` header. The return path stays in the session.
- A link opens a page that does a `POST`. Reset and activation wait for the user. A sign-in link posts on page load when nobody is signed in, so a mail scanner that runs scripts could use the token up (user, 2026-12-28).
- The token is removed from the address bar at once and never saved in `landingUrl`. Send `Referrer-Policy: no-referrer`.
- A code request is tied to the session that asked for it. A sign-in link is not: whoever has it can sign in.
- `email/check` tells if an email has an account (accepted, user flow); 10 a minute per IP. It never answers an id, name or full phone.

## Private data

- Never log email, phone, name, code, password, token or answers.
- Account and workflow answers: `Cache-Control: no-store`. Pages with a user: `private, no-store`, and the CDN skips its cache.
- Leads: consent is given by sending; the text is under the button (user decision 29: the form has three fields only). The server sends the text and its version upstream. The text itself waits for the user.

## Tests

Bad origin, wrong content type, 429, unknown email gives the same answer, evil return paths (`//evil`, `/\evil`, `https:`), fake `Host`, link from another session, session id changes at login, no key, token, password or personal data in `logs` or server logs.
