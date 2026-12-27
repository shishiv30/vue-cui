# Browser API: principles

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | doing | application-developer | —          | 2026-12-24 |

The one contract between the browser and our Node server. It never changes because an SOA changed.

## Rules

1. **Plain words.** `login`, not `authentication`. If it needs explaining, pick another word.
2. **One shape:** `/api/<thing>/<action>`. Our routes already read like this: `/api/property/search`, `/api/school/search`. **Finding by words or filters is always `search`**, never `find`, `query` or `lookup`: `/api/property/search`, `/api/poi/search`, `/api/school/search`; a geo text search would be `/api/geo/search`.
3. **Account basics are one word:** everything about the user is under `/api/user/`; `/api/me` stays.
4. **Two methods.** `GET` reads. `POST` changes something. The path says what happens.
5. **JSON in, JSON out.** camelCase fields. Dates in ISO 8601. Money as plain numbers.
6. **Same words everywhere.** An email is `email` in every call. An id is `<thing>Id`.
7. **The user comes from the session.** The browser never sends a `userId`.
8. **No version in the path.** Client and server ship together. Add `/v2` only if an outside client appears.
9. **No upstream trace.** No upstream names, ids explained by upstream rules, or error text.

## Answers

- Success: HTTP 200 and the data itself, for example `{ "user": { "firstName": "Ann" } }`. A change with nothing to say returns `{ "ok": true }`.
- Failure: the right HTTP status and one shape ([errors.md](errors.md)).

Existing page routes wrap data as `{ code, data, error, cost }`. Leave them. New routes use the simple shape. Do not add the wrapper to new routes.

## One browser helper

Extend `client/src/utils/fetchJson.ts`. `getJson` returns `null` on any failure, so it cannot show "wrong password" or detect a conflict. Add one `postJson` (and a detailed `GET`) that returns the same `Result` as the server. No new API client library.

## Route layout

`server/routes/api.<thing>.ts`: check input, call `soa.<domain>`, answer. No mapping in routes. Each route has swagger docs, a test with a stubbed `soa`, and a row in [endpoints.md](endpoints.md).
