# Home value service

Task APP-02. Verified live 2026-12-23. App: [home valuation](../integration/apps/valuation.md). Endpoint: [`GET /api/value/get`](../integration/api/endpoints.md).

## 1. Summary

- **Purpose:** estimated value and range of one home, by property id.
- **State:** reachable. Read call works with the shared key.
- **Base URL:** `{AVM_API_DOMAIN}` (includes the service path prefix; no trailing slash). Set in `server/soa/.env.local`; host of the current dev values. Stage and production not checked.
- **Spec:** none found (`/v3/api-docs`, `/v2/api-docs`, `/swagger.json` answer 404; the UI page loads only its default sample).

## 2. Auth and config

| Item   | Value                                                                                  |
| ------ | -------------------------------------------------------------------------------------- |
| Header | `X-MData-Key: <SOA_API_KEY>` (no key → 401 `APP_KEY_INVALID`)                          |
| Env    | `AVM_API_DOMAIN`, `SOA_API_KEY`, `SOA_TIMEOUT` (default 5000 ms)                       |
| Config | `config.avmApiDomain` (**missing today**, add to `server/soa/config.ts`)               |
| Fetch  | `fetchFromSoa(config.avmApiDomain, 'GET', '/publicrecord/currentdata/...', { query })` |

`server/soa/.env.example` already lists the name.

## 3. Endpoints

| Method | Path                                                    | Purpose                    | Used                  |
| ------ | ------------------------------------------------------- | -------------------------- | --------------------- |
| GET    | `/publicrecord/currentdata/propertyId?propertyId=`      | value and range            | planned (APP-03)      |
| GET    | `/publicrecord/history/{publicRecordId}?months=12`      | value history (not called) | no                    |
| GET    | `/publicrecord/{publicRecordId}` (not called)           | value by record id         | no                    |
| GET    | `{PROPERTY_API_DOMAIN}/properties/{id}/primary-listing` | `permitAvm` flag           | yes (listing adapter) |

The second and third rows come from project notes and the reference implementation only.

## 4. Contract

### 4.1 `GET /publicrecord/currentdata/propertyId` (verified)

| Param        | Type   | Notes                                                                        |
| ------------ | ------ | ---------------------------------------------------------------------------- |
| `propertyId` | string | Our property id (`mlsPublicRecordAssociation.id`, the id in URLs). Required. |

200, about 144 B. Sample (public home, id not shown):

```json
{
	"id": "xxxxxxxxxxxx",
	"valuation": 428000,
	"minValuation": 401100,
	"maxValuation": 455000,
	"valuationDate": "2026-09-28"
}
```

One more date field (upstream processing date, `YYYY-MM-DD`) is also sent. Ignore it.

| Field           | Type   | Notes                                                             |
| --------------- | ------ | ----------------------------------------------------------------- |
| `id`            | string | Upstream record id. Not our `propertyId`. Do not expose.          |
| `valuation`     | number | Whole dollars. No currency field (USD assumed).                   |
| `minValuation`  | number | Low end. Present in both samples.                                 |
| `maxValuation`  | number | High end. Present in both samples.                                |
| `valuationDate` | string | `YYYY-MM-DD`. Both samples were 86 days old: show it on the page. |

No `permitAvm` field in this answer.

## 5. Behavior notes

| Case                                 | Status | Body                                              | Latency |
| ------------------------------------ | ------ | ------------------------------------------------- | ------- |
| Home with an estimate (2 of 4 tried) | 200    | above                                             | 120-330 |
| Home without an estimate             | 404    | `{ timestamp, status, error: "Not Found", path }` | 120-260 |
| Unknown id, malformed id             | 404    | same shape                                        | 120-160 |
| Empty or missing `propertyId`        | 400    | same shape, `"Bad Request"`                       | ~110    |
| No key                               | 401    | `{ error: { type: "APP_KEY_INVALID", ... } }`     | ~290    |

Latency in ms.

- **No estimate is normal.** 2 of 4 sampled homes for sale had none. Too small a sample for a rate.
- "No estimate" and "bad id" look the same (404).
- Rate limits: none seen, none documented. Not tested.
- Nulls, zero values, partial range: not seen. Treat `valuation <= 0` or a missing field as "no value".
- `fetchFromSoa` returns `null` for every failure, so an outage looks like "no estimate". To separate them, the client must pass the status to `upstreamFailure` (`server/soa/errors.ts`).

### `permitAvm` (read this first)

- The flag is on the listing, not on the value answer. `primary-listing` returns it (verified).
- All 126 listings sampled in three zip codes had `permitAvm: false`.
- The value service still returned a number for such a home. The server must hide it.
- With the default in the app doc ("do not show"), real data in this environment always gives the empty state.
- Not checked: `primary-listing` for a home with no listing (off market).

## 6. Mapping table

| Upstream        | Our field | Transform                       | Helper                        |
| --------------- | --------- | ------------------------------- | ----------------------------- |
| `valuation`     | `value`   | positive number, else no answer | new `server/soa/value/map.ts` |
| `minValuation`  | `low`     | positive number, else no answer | same                          |
| `maxValuation`  | `high`    | positive number, else no answer | same                          |
| `valuationDate` | `date`    | string as sent (`YYYY-MM-DD`)   | same                          |
| `permitAvm`     | (gate)    | not `true` → no answer          | listing answer                |

Never return `value` alone: the page shows value, range and date.

## 7. Example code

```bash
curl -s -m 15 -H "X-MData-Key: $SOA_API_KEY" \
  "$AVM_API_DOMAIN/publicrecord/currentdata/propertyId?propertyId=$PROPERTY_ID"
```

`helpers/types/value.ts`:

```ts
export interface HomeValue {
	value: number;
	low: number;
	high: number;
	date: string;
}
```

`server/soa/value/map.ts` (one object, so no list mapper):

```ts
import type { HomeValue } from '../../../helpers/types/value.js';

const money = (n: unknown) => (typeof n === 'number' && n > 0 ? Math.round(n) : 0);

export function toHomeValue(raw: any): HomeValue | null {
	const value = money(raw?.valuation);
	const low = money(raw?.minValuation);
	const high = money(raw?.maxValuation);
	const date = String(raw?.valuationDate || '');
	return value && low && high && date ? { value, low, high, date } : null;
}
```

`server/soa/value/api.ts` (then export as `soa.value` in `server/soa/index.ts`):

```ts
import { fail, ok } from '../../../helpers/types/result.js';
import { fetchFromSoa } from '../client.js';
import config from '../config.js';
import { getPropertyListingInfoById } from '../listing/api.js';
import { toHomeValue } from './map.js';

export async function getValue(propertyId: string) {
	const [listing, raw] = await Promise.all([
		getPropertyListingInfoById(propertyId),
		fetchFromSoa(config.avmApiDomain, 'GET', '/publicrecord/currentdata/propertyId', {
			query: { propertyId },
		}),
	]);
	const value = (listing as any)?.permitAvm === true ? toHomeValue(raw) : null;
	return value ? ok(value) : fail('not_found');
}
```

Route (in the router file chosen at kickoff, style of `server/routes/api.workflow.ts`):

```ts
/**
 * @openapi
 * /api/value/get:
 *   get:
 *     summary: Estimated home value and range
 *     parameters:
 *       - { in: query, name: propertyId, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: "value, low, high, date" }
 *       400: { description: invalid_input }
 *       404: { description: not_found (no value to show) }
 */
router.get('/value/get', async (req, res) => {
	const id = String(req.query.propertyId || '');
	if (!/^[\w-]{1,64}$/.test(id)) {
		return sendResult(res, fail('invalid_input', { propertyId: 'required' }));
	}
	return sendResult(res, await soa.value.getValue(id));
});
```

Browser:

```ts
const result = await getResult<HomeValue>(
	`/api/value/get?propertyId=${encodeURIComponent(propertyId)}`,
);
// result.ok → show value, range and date; 'not_found' → empty state
```

## 8. Downstream impact

No caller today. Later: the valuation workflow steps (APP-03) and the homeowner page. Removing `low`, `high` or `date` breaks the "never only one number" rule.

## 9. Open questions and risks

- May we show a value when `permitAvm` is not true? Default no (see section 5: always empty in this data).
- Off-market homes: what decides permission when there is no listing?
- Data age: about three months.
- Stage and production: host, key and data not checked.
