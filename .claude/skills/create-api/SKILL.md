---
name: create-api
description: Build new APIs from a Swagger/OpenAPI document. Use when the user wants to create API routes from an external API spec, proxy SOA endpoints, or add documented API handlers from a swagger document.
---

# Create API from Swagger Document

Build new API routes from a provided Swagger/OpenAPI document. Covers config, docs, fetch layer, mappers, and router registration.

Start from `docs/api/<name>.md`, written by `api-specialist` with the `api-investigation` skill. It already has the spec, the verified contract, the mapping table and example code. If it doesn't exist yet, run that investigation first.

## Workflow

### 1. Add config

In `server/soa/config.ts` add the base URL (e.g. `ratesApiDomain` from `RATES_API_DOMAIN`). All services share `soaApiKey`.

Add the name to `server/soa/.env.example` and the value to `server/soa/.env.local`. A host that is not an SOA service goes in `server/config.ts` and the root `.env.local`.

### 2. Create the calls

In `server/soa/<domain>/api.ts`, one function per job, using `fetchFromSoa` (`server/soa/client.ts`). It adds the key header, timeout, parsing and the masked curl:

- `options.query` → query string
- `options.body` → JSON for POST/PUT
- `options.isPrivate: true` → for every user or lead call; hides the body, query values and ids in the logged curl

Export the domain from `server/soa/index.ts`. Code outside the folder calls only `soa.<domain>.<function>`.

### 3. Create mapper (helpers)

**Property / listing fields (SOA Pure):** normalize in `helpers/property.ts` via `mapSOADataToMetadata` first. Presentation and comp shapes (`album`, `tags`, `timeline`, etc.) belong in `helpers/article.ts` (`mapPropertyToArticle`, `mapPropertyDetailToArticle`, `mapXToComp`). Do not map listing display fields only in routers or EJS.

In `helpers/geo.ts` (SOA response mappers) or a dedicated helper when not geo-related:

- **Item mappers**: `mapSoaXxxToGeo(item)` – one raw item → UI model
- **Response mappers**: `mapSoaXxxResponse(raw)` – raw response → UI array/object
- **ensureArray(raw)** – handle `array`, `{ data: array }`, `{ list: array }`

Response mappers encapsulate `ensureArray` + item mappers. Keep all mapping logic in the mapper; the router only calls the response mappers.

### 4. Add router

Create `server/routes/api.<name>.ts` (e.g. `api.soa.ts`):

- Import `soa` from `server/soa/index.ts`
- Import response mappers from the mapper helper
- Define exported handlers: `fetch → mapXxxResponse(raw) → res.json(result)`
- Register routes before any catch-all
- Optional catch-all proxy for other paths (GET/POST/DELETE)
- Add `router.use(express.json())` only if POST body parsing is needed

Do **not** put `ensureArray`, `map*ToGeo`, or other mapping logic in the router. The router focuses on registering APIs and delegating to fetch + mapper.

### 5. Mount router

In `server/routes/index.ts`:

```js
import apiSoaRouter from './api.soa.js'; // .js suffix: ESM import of the .ts file
router.use('/api/soa', apiSoaRouter);
```

Add the new routes file to `server/swaggerConfig.ts` `apis` array if you use JSDoc Swagger.

### 6. Add Swagger JSDoc

Above each route, add `@swagger` blocks:

- **Parameters**: `in: path`, `required`, `description`, `schema` with `type`, `example`, `pattern` where relevant
- **Responses**: `content.application/json.schema` with `type`, `items`, `properties`, `required`, `description`
- **400/500**: Error responses

Use the UI model shape in response schemas, not the raw upstream shape.

### 7. SOA proxy routes (semantic names + input remap)

When adding explicit SOA proxy endpoints (e.g. Property, School):

- **Semantic route names**: Use handler names as paths (e.g. `/getPropertyByPath`) instead of raw SOA paths (e.g. `/mlsPublicRecordAssociations/url`).
- **Input remapping**: Map client params to SOA format in the handler (e.g. `path` → `url`, `propertyId` from query or path).
- **Full Swagger input/output** for each endpoint:
  - **Input**: All parameters (query, path) with `schema`, `description`, `required`; for POST, add `requestBody` with `application/json` schema.
  - **Output**: `responses.200.content.application/json.schema` with `type: object`, `additionalProperties: true` for passthrough SOA responses.
  - **Errors**: `400`, `404`, `503` with `schema: { type: object, properties: { error: { type: string } } }`.
- **Path variants**: When an ID can be passed via query or path (e.g. `?propertyId=123` vs `/getXById/123`), add separate `@swagger` path entries for each variant so both appear in Swagger UI.
- **Shared helper**: keep a small helper inside the domain `api.ts` (e.g. `proxyToPropertyPath` in `server/soa/listing/api.ts`) to avoid duplication.

Reference: `server/routes/api.soa.property.ts` (HTTP) and `server/soa/listing/` (calls, mapping, enums).

- **No public route needed?** Add only `server/soa/<domain>/api.ts`, as `server/soa/market/api.ts` does.

## Example handler

```js
export async function getRatesHandler(req, res) {
  try {
    sendJson(res, mapRates(await soa.rates.getRates(req.query)));
  } catch (error) {
    handleSoaError(res, error);
  }
}
```

## Done checklist

- Built from `docs/api/<name>.md`, which is updated if reality differed
- Config/env keys were added or verified
- Route handlers delegate to fetch + mapper layers
- Swagger docs represent UI-facing response shape
- Router is mounted and reachable from `server/routes/index.ts`
