/**
 * SOA-10 swap drill (requirement AC3): with `server/soa/` replaced by a stub for a made-up
 * vendor (test/stub-soa/), search, detail, market and nearby pages give the same page model as
 * the recorded one. Nothing outside the SOA folder is changed or told.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
	CASES,
	STUB_CONFIG,
	muteConsole,
	runCase,
	stubConfig,
} from '../scripts/lib/soaFixtures.mjs';
import * as stub from './stub-soa/soa.js';
import { vendorFetch } from './stub-soa/vendor.js';

/** Not a listing, market or nearby page. */
const SKIP = ['boundary'];

const realFetch = global.fetch;
let soa;
let real;
let restoreConfig;

before(async () => {
	const restoreConsole = muteConsole();
	const { default: config } = await import('../server/config.js');
	({ soa } = await import('../server/soa/index.js'));
	restoreConsole();
	restoreConfig = stubConfig([config], STUB_CONFIG);
	real = { ...soa };
	// The swap. The real folder has no say from here on.
	Object.assign(soa, { listing: stub.listing, market: stub.market });
});

after(() => {
	Object.assign(soa, real);
	global.fetch = realFetch;
	restoreConfig?.();
});

describe('SOA swap drill', () => {
	for (const name of Object.keys(CASES).filter((name) => !SKIP.includes(name))) {
		const file = new URL(`./fixtures/soa/${name}.json`, import.meta.url);
		const skip = !existsSync(file) && 'not recorded: npm run fixtures:soa';
		test(name, { skip }, async () => {
			const { now, input, calls, output } = JSON.parse(readFileSync(file, 'utf8'));
			const asked = [];
			global.fetch = vendorFetch(calls, asked);

			const restoreConsole = muteConsole();
			let actual;
			try {
				actual = await runCase(input, now);
			} finally {
				restoreConsole();
			}

			assert.equal(asked.length, calls.length, 'the vendor was asked for other data');
			assert.deepEqual(actual, output);

			for (const { path, query, recorded } of asked) {
				// The same home, and the same areas, reach the new vendor.
				const id = /^\/properties\/([^/]+)/.exec(recorded.path)?.[1];
				if (id) assert.equal(path.split('/')[3], id);
				if (path === '/v9/stats') {
					const [, , town, post, hood, shire] = recorded.path.split('/');
					assert.deepEqual(query, {
						town: `T${town}`,
						post: `P${post}`,
						hood: `H${hood}`,
						shire: `S${shire}`,
					});
				}
				// Only our words reach the new vendor layer.
				if (path === '/v9/homes/find' && name === 'search-rental') {
					assert.equal(JSON.parse(query.want).propertyStatus, 'rental');
				}
			}
		});
	}

	test('the stub has every job the app calls', () => {
		const jobs = {
			listing: [
				'searchListingsByGeo',
				'searchListingById',
				'searchHistoryById',
				'searchNearbyByPoint',
				'searchNearbySoldByPoint',
			],
			market: ['searchMarketByGeo'],
		};
		for (const [domain, names] of Object.entries(jobs)) {
			for (const job of names) assert.equal(typeof stub[domain][job], 'function', job);
		}
	});
});
