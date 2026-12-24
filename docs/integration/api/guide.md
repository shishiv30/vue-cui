# Browser API: build guide

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | doing | application-developer | SOA-05     | 2026-12-24 |

| Task   | Do                                                                                                         | Check                               |
| ------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| API-01 | `helpers/types/result.ts`: `Result`, `ErrorCode`. One server function turns a `Result` into an HTTP answer | Unit test for every code            |
| API-02 | `server/middleware/guard.ts`: origin, content type, rate limit                                             | Tests in [security.md](security.md) |
| API-03 | Session flags, regenerate helper, no sessions for bots                                                     | Session tests                       |
| API-04 | `postJson` and a detailed `GET` in `client/src/utils/fetchJson.ts`                                         | Unit test: 401, 409, offline        |
| API-05 | Shared session store. Later: only with more than one server                                                | Restart keeps the login             |

## Add one endpoint

1. Add its row in [endpoints.md](endpoints.md) first. Agree on the words.
2. Check that `soa.<domain>` has the function ([new-soa-guide](../soa/new-soa-guide.md)).
3. Write the route: check input, call, answer.
4. Test it with a stubbed `soa`: success, each error, no session.
5. Add swagger docs. Set the row to `done`.
