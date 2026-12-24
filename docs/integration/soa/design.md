# SOA isolation: design

| Doc      | Build | Owner                 | Depends on                    | Updated    |
| -------- | ----- | --------------------- | ----------------------------- | ---------- |
| approved | doing | application-developer | [requirement](requirement.md) | 2026-12-23 |

## Layout

```
server/soa/
  index.ts       the only public entry: exports `soa`
  config.ts      env names, defaults, startup checks
  client.ts      the only upstream fetch: headers, timeout, parsing, masked curl
  errors.ts      upstream status and code -> our error code
  listing/       api.ts  map.ts  enums.ts
  market/        api.ts  map.ts
  boundary/      api.ts
  user/          api.ts  map.ts  enums.ts
  lead/          api.ts  map.ts  enums.ts
  value/         api.ts  map.ts
  homeowner/     api.ts  map.ts       (gRPC today)
  rates/         api.ts  map.ts
  workflow/      api.ts  map.ts       (only if the SOA stores workflows)
  ids/           our geo path -> vendor geo id
  fixtures/      sample upstream answers, cleaned
  .env.example
  README.md
```

| File       | Job                                                                               | Must not                       |
| ---------- | --------------------------------------------------------------------------------- | ------------------------------ |
| `api.ts`   | One function per job, named in our words. Calls `client.ts`, returns mapped data. | Contain field mapping          |
| `map.ts`   | Pure functions: our input -> upstream body, upstream answer -> our type.          | Fetch, log, build UI text      |
| `enums.ts` | Upstream value <-> our value, both ways.                                          | Be imported outside its domain |

Create a file only when it has content. No empty `enums.ts`.

## The contract

- **The app owns the types.** They live in `helpers/types/` (`listing.ts`, `market.ts`, `user.ts`, `lead.ts`, `value.ts`, `rates.ts`, `result.ts`).
- The folder **implements** them. A new SOA must return the same types.
- Adapters return plain data, never UI models. `helpers/` still builds cards, tiles and text.

```ts
// server/soa/index.ts (sketch)
export const soa = { listing, market, boundary, user, lead, value, homeowner, rates };

// caller, outside the folder
const result = await soa.user.login({ email, password });
```

Example: the same job, two names.

| Ours                | Upstream today                       | Another SOA might say         |
| ------------------- | ------------------------------------ | ----------------------------- |
| `soa.user.login`    | `POST /authentication`               | `POST /securityEntry`         |
| `soa.user.sendCode` | `POST /email/otp`, `POST /phone/otp` | `POST /verificationOfProfile` |
| `soa.lead.send`     | `POST /hotleads`                     | `POST /prospect`              |

Only `api.ts`, `map.ts` and `enums.ts` know the right-hand columns.

## Calls and errors

Today `fetchFromSoa` turns every failure into `null` (`server/controllers/realestate.ts`). A login cannot tell a wrong password from an outage. The new client returns a result:

```ts
type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; retryAfter?: number };
```

- Page reads may turn a failure into "hide this section", as today.
- Writes must handle the code. Codes: [api/errors.md](../api/errors.md).
- A write that times out has an **unknown** outcome. Never retry it automatically.
- gRPC uses the same `Result`, error codes and timeout. Callers cannot tell the transport.

## Logging

Keep one log system. `logStep` and `runWithSoaLogs` are general, so they live in `server/utils/requestLog.ts`. The curl recorder stays in `client.ts` and masks keys, tokens, ids in paths and the whole body of user and lead calls. Curls also go to the browser in the `logs` field, by design ([decision 15](../plan/decisions.md)), so masking is what protects them.

## Boundary check

One `node:test` file, run by `npm test`:

1. Outside files import only `server/soa/index`. The app's own `server/config.ts` holds no SOA value.
2. No SOA env name, `X-MData-Key` or known upstream enum outside the folder. The list of words comes from the folder itself.
3. `server/soa/` imports only from itself, `helpers/`, `server/utils/` and packages. Never controllers, pages or client.

`npm run lint` covers only `scripts/`, so ESLint is not enough. No CI job runs `npm test` today: add one.

## Trade-offs

| Choice                          | Why                                         | Cost                                        |
| ------------------------------- | ------------------------------------------- | ------------------------------------------- |
| Types outside the folder        | The app must not change when the SOA does   | A brand-new field touches the type too      |
| No generic "mapping DSL"        | Plain functions are easier to read and test | A few more lines per field                  |
| One `soa` object                | One import, easy to stub in tests           | —                                           |
| No switch between two live SOAs | Nobody needs it                             | Needed later: pick the export in `index.ts` |
