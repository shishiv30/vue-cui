# How to connect a new SOA

| Doc      | Build | Owner          | Depends on | Updated    |
| -------- | ----- | -------------- | ---------- | ---------- |
| approved | todo  | api-specialist | SOA-10     | 2026-12-23 |

Use this after the isolation work is done. It is also the test of that work.

## A. Add one service to the current SOA

1. Investigate and write `docs/api/<name>.md` (`api-investigation` skill): paths, fields, limits, errors, test inputs.
2. Add the env name to `server/soa/config.ts` and `.env.example`.
3. Write or reuse our type in `helpers/types/`. Use our words. Do not copy upstream names.
4. Write `<domain>/map.ts` with a cleaned fixture and a unit test.
5. Write `<domain>/api.ts`: function name = the job (`getRates`, not `retrieveLendingData`).
6. Map upstream errors in `errors.ts`.
7. Export it from `index.ts`.

## B. Replace the whole SOA

1. Fill this table for every function in `server/soa/index.ts`:

   | Our function | New path | Input map | Output map | Error map | Gap |
   | ------------ | -------- | --------- | ---------- | --------- | --- |

2. Mark each gap: **build** (combine two calls), **hide** (the feature is off) or **ask** (business decision).
3. Build the new vendor id map in `ids/`.
4. Replace `config.ts`, `client.ts`, `errors.ts`, then one domain at a time. Unit tests keep the same expected output.
5. Run the boundary test and the page fixtures.

If a step needs a change outside `server/soa/`, stop. Either the type leaks an upstream idea, or it is a new product feature. Write it in [decisions](../plan/decisions.md).

## Naming check

- Would a new teammate understand the word without reading the upstream docs?
- Is it the word the user interface uses?
- Is it the shortest clear word? `login`, `code`, `lead`, `value`, `rates`.
