/** Listing dates: the property's zone, from upstream text to what the page shows. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { createServer } from 'vite';
import { mapDetailSummary, mapPropertyDetailToArticle } from '../helpers/article.js';
import { mapOpenHousesToComp } from '../helpers/property.js';
import { toHistory, toListing } from '../server/soa/listing/map.js';
import { searchTimeZoneByZipcode } from '../server/utils/searchTimeZoneByZipcode.js';

const raw = (fields = {}, zipCode = '78701') => ({
	mlsPublicRecordAssociation: { id: 'p1' },
	listingStatus: { name: 'ACTIVE' },
	listingUrl: 'x',
	address: { city: 'Austin', state: 'TX', zipCode },
	...fields,
});

describe('searchTimeZoneByZipcode', () => {
	test('takes a 5 digit, ZIP+4 or number zipcode', () => {
		assert.equal(searchTimeZoneByZipcode('78701'), 'America/Chicago');
		assert.equal(searchTimeZoneByZipcode('78701-1234'), 'America/Chicago');
		assert.equal(searchTimeZoneByZipcode(78701), 'America/Chicago');
		assert.equal(searchTimeZoneByZipcode(601), 'America/Puerto_Rico');
	});

	test('unknown or missing → undefined', () => {
		for (const zip of ['00000', 'abc', '', null, undefined]) {
			assert.equal(searchTimeZoneByZipcode(zip), undefined, String(zip));
		}
	});
});

describe('listing dates', () => {
	test('midnight is local midnight, a clock time is UTC', () => {
		const listing = toListing(
			raw({ listDate: '2026-12-14 00:00:00', createdAt: '2026-12-24 05:54:59' }),
		);
		assert.equal(listing.timeZone, 'America/Chicago');
		assert.equal(listing.listDate.toISOString(), '2026-12-14T06:00:00.000Z');
		assert.equal(listing.createDate.toISOString(), '2026-12-24T05:54:59.000Z');
	});

	test('no known zone → UTC', () => {
		const listing = toListing(raw({ listDate: '2026-12-14' }, '00000'));
		assert.equal(listing.listDate.toISOString(), '2026-12-14T00:00:00.000Z');
	});

	test('a listing made minutes ago reads in minutes', () => {
		const made = new Date(Date.now() - 7 * 60 * 1000);
		const text = made.toISOString().slice(0, 19).replace('T', ' ');
		const summary = mapDetailSummary(toListing(raw({ onMarketDateTime: text })));
		assert.match(summary.note, /for sale 7 minutes$/);
	});

	test('the sold date is the day in the listing zone', () => {
		const listing = toListing(
			raw({
				listingStatus: { name: 'SOLD' },
				soldDate: '2026-12-03 02:00:00',
				onMarketDateTime: '2026-12-02 05:00:00',
			}),
		);
		assert.match(mapDetailSummary(listing).note, /^last sold 12\/02\/2026 /);
	});

	test('history: timestamps newest first, undated last, shown MM/DD/YYYY', () => {
		const history = toHistory([
			{ type: 'no date' },
			{ date: '2024-01-15', type: 'Listed' },
			{ date: '2025-06-02 02:00:00', type: 'Sold' },
		]);
		const detail = mapPropertyDetailToArticle(toListing(raw()), history);
		assert.deepEqual(
			detail.metadata.histories.map((row) => row.date),
			['2025-06-02T02:00:00.000Z', '2024-01-15T06:00:00.000Z', ''],
		);
		assert.deepEqual(
			detail.timeline.entries.map((entry) => entry.date),
			['06/01/2025', '01/15/2024', ''],
		);
	});
});

describe('open house times', () => {
	const zone = 'America/Chicago';
	const times = (row) => {
		const { startAt, endAt } = mapOpenHousesToComp([row], zone).items[0];
		return [startAt, endAt];
	};

	test('day and clock time are local to the listing', () => {
		const expected = ['2026-07-04T18:00:00.000Z', '2026-07-04T20:00:00.000Z'];
		for (const startDate of ['2026-07-04', '2026-07-04 00:00:00', '2026-07-04T12:00:00Z']) {
			assert.deepEqual(
				times({ startDate, startTime: '13:00:00', endTime: '3:00 PM' }),
				expected,
				startDate,
			);
		}
	});

	test('endDate is used when sent', () => {
		assert.deepEqual(
			times({ startDate: '2026-07-04', endDate: '2026-07-05', endTime: '15:00:00' }),
			['2026-07-04T05:00:00.000Z', '2026-07-05T20:00:00.000Z'],
		);
	});

	test('no startDate: the row stays, without startAt', () => {
		const comp = mapOpenHousesToComp([{ startTime: '13:00:00', endTime: '15:00:00' }], zone);
		assert.equal(comp.timeZone, zone);
		assert.deepEqual(comp.items, [{ startTime: '13:00:00', endTime: '15:00:00' }]);
	});

	test('the calendar shows 14 days of the listing zone as MM/DD/YYYY', async (t) => {
		const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
		try {
			const { default: OpenHouses } = await vite.ssrLoadModule(
				'/client/src/components/DetailBodyOpenHouses.vue',
			);
			// 23:00 on 10/31 in Chicago, already 11/01 in UTC; DST ends within the range.
			t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-01T04:00:00Z') });
			const model = mapOpenHousesToComp(
				[{ startDate: '2026-11-02', startTime: '13:00:00' }, { startTime: '15:00:00' }],
				zone,
			);
			const html = await renderToString(createSSRApp(OpenHouses, { model }));
			const labels = [...html.matchAll(/open-house-date">([^<]*)</g)].map((match) => match[1]);
			assert.equal(new Set(labels).size, 14);
			assert.deepEqual(labels.slice(0, 3), ['10/31/2026', '11/01/2026', '11/02/2026']);
			assert.equal(labels[13], '11/13/2026');
			assert.match(html, /open-house-weekday">Sat</);
			assert.equal(html.match(/class="tag openhouse"/g).length, 1);
			assert.match(html, /openhouse[^>]*>(<!--[^>]*-->)*<span[^>]*>Mon</);
		} finally {
			t.mock.timers.reset();
			await vite.close();
		}
	});
});
