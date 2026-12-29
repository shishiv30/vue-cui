# Rates service

Task APP-04. Checked 2026-12-23. App: [mortgage rate estimate](../integration/apps/rates.md). Endpoint: [`GET /api/rates/get`](../integration/api/endpoints.md).

**Not verified. No live call was made:** `RATES_API_DOMAIN` is empty. Everything below comes from the reference implementation's code and project notes. Do not treat it as a contract.

## 1. Summary

- **Purpose:** today's mortgage rates by state and loan term.
- **State:** unknown (no host).
- **Base URL:** `{RATES_API_DOMAIN}` (empty in `server/soa/.env.local`).

## 2. Auth and config

| Item   | Value                                                                  |
| ------ | ---------------------------------------------------------------------- |
| Header | Unknown. The reference implementation sends none.                      |
| Env    | `RATES_API_DOMAIN`, `SOA_TIMEOUT` (default 5000 ms)                    |
| Config | `config.ratesApiDomain` (**missing today**)                            |
| Fetch  | `fetchFromSoa` (always sends `X-MData-Key` when set: confirm it is OK) |

If the service is outside our gateway, do not send our shared key to it. That needs an option in `client.ts`.

## 3. Endpoints

| Method | Path                                              | Purpose        | Used             |
| ------ | ------------------------------------------------- | -------------- | ---------------- |
| GET    | `/api/lending/mortgage_rates?state=&termInYears=` | rates by state | planned (APP-05) |

## 4. Contract (from reference code, unverified)

| Param         | Type   | Notes                                   |
| ------------- | ------ | --------------------------------------- |
| `state`       | string | 2 letters, upper case                   |
| `termInYears` | int    | Only `30` is used there. Others unknown |

The code reads the answer as an array and uses these fields:

| Field                                       | Read as                                   |
| ------------------------------------------- | ----------------------------------------- |
| `loanType`                                  | `Conforming` is the one kept              |
| `mortgageRateScenario.requestedLoanPurpose` | `Purchase` or `RefiRateTermLimitedCO`     |
| `term`                                      | number of years                           |
| `rate`                                      | number above 0; shown as percent (`x.x%`) |
| `apr`                                       | number                                    |
| `currentAsOfDate`                           | date of the rate; format unknown          |

Selection there: lowest `rate` among matching rows. It caches one day per state and purpose, with a 5 s timeout.

## 5. Behavior notes

Unknown: real shape, types and nulls, errors for a bad state or term, latency, limits.

## 6. Mapping table (proposed)

| Upstream          | Our field | Transform                               |
| ----------------- | --------- | --------------------------------------- |
| `rate`            | `rate`    | lowest matching row, percent            |
| `currentAsOfDate` | `date`    | ISO timestamp, UTC when no zone (verify the format) |

## 7. Example code (sketch, not run)

```bash
curl -s -m 15 "$RATES_API_DOMAIN/api/lending/mortgage_rates?state=TX&termInYears=30"
```

`server/soa/rates/map.ts`:

```ts
export function toRate(raw: unknown, years: number) {
	const rows = (Array.isArray(raw) ? raw : []).filter(
		(row) =>
			row?.loanType === 'Conforming' &&
			row.mortgageRateScenario?.requestedLoanPurpose === 'Purchase' &&
			row.term === years &&
			row.rate > 0,
	);
	if (!rows.length) return null;
	const best = rows.reduce((low, row) => (row.rate < low.rate ? row : low));
	const date = stringToDate(best.currentAsOfDate)?.toISOString();
	return date ? { rate: best.rate as number, date } : null;
}
```

`server/soa/rates/api.ts`:

```ts
import { fail, ok } from '../../../helpers/types/result.js';
import { fetchFromSoa } from '../client.js';
import config from '../config.js';
import { toRate } from './map.js';

export async function getRates(state: string, years: number) {
	const raw = await fetchFromSoa(config.ratesApiDomain, 'GET', '/api/lending/mortgage_rates', {
		query: { state, termInYears: years },
	});
	if (raw === null) return fail('unavailable');
	const rate = toRate(raw, years);
	return rate ? ok(rate) : fail('not_found');
}
```

Route and browser call follow [home-value.md](home-value.md), section 7: check `state` (2 letters) and `years`, answer with `sendResult`, cache for a short time on the server.

## 8. Downstream impact

No caller today. Later: the rate workflow (APP-05) and homeowner monthly savings (refinance purpose).

## 9. Needed from a person

1. The value of `RATES_API_DOMAIN` (dev), in `server/soa/.env.local`. The reference implementation's rates-service host setting is the source.
2. Does it need a key or other header?
3. May this demo call it (owner, terms, legal text for a shown rate)?

Then re-run APP-04: happy path, bad state, other terms, date format, latency, limits.
