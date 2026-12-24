/**
 * helpers/market.ts: dpp-data3 → market section (tiles, price links, FAQ). Inline fixtures, no network.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../helpers/market.js';
import { toMarket } from '../server/soa/market/map.js';

const mapMarket = (raw, geo, path) => ui.mapMarket(toMarket(raw), geo, path);
const mapTrends = (raw, geo) => ui.mapTrends(toMarket(raw), geo);

function stat(monthYear, listPrice, extra = {}) {
	return {
		monthYear,
		allTypeMedianListPrice: listPrice,
		allTypeMedianPricePerSqftHouse: 250.4,
		allTypeMedianDom: 41.6,
		allTypeTotalInventory: 1234,
		allTypeDistressedPercent: 3.2,
		...extra,
	};
}

const geo = {
	type: 'zipcode',
	state: 'TX',
	neighborhood: 'Zilker',
	zipcode: '78704',
	city: 'Austin',
	county: 'Travis County',
};
const path = '/property/tx/austin';

describe('mapMarket', () => {
	test('null, empty or all-empty lists → null', () => {
		assert.equal(mapMarket(null, geo, path), null);
		assert.equal(mapMarket({}, geo, path), null);
		assert.equal(
			mapMarket({ dailyCityStatisticsList: [], dailyCountyStatisticsList: null }, geo, path),
			null,
		);
	});

	test('most local geo with data wins: nbhd → zip → city → county', () => {
		const raw = {
			dailyCountyStatisticsList: [stat('2026/11', 500000)],
			dailyCityStatisticsList: [stat('2026/11', 400000)],
			dailyZipcodeStatisticsList: [],
		};
		assert.equal(mapMarket(raw, geo, path).title, 'Austin real estate market');
		raw.dailyZipcodeStatisticsList = [stat('2026/11', 600000)];
		assert.equal(mapMarket(raw, geo, path).title, '78704 real estate market');
	});

	test('a geo without a display name is skipped', () => {
		const raw = {
			dailyZipcodeStatisticsList: [stat('2026/11', 600000)],
			dailyCityStatisticsList: [stat('2026/11', 400000)],
		};
		assert.equal(mapMarket(raw, { city: 'Austin' }, path).title, 'Austin real estate market');
	});

	test('tiles read the last month, rounded; distressed is dropped', () => {
		const raw = {
			dailyCityStatisticsList: [stat('2026/06', 400000), stat('2026/11', 450000.6)],
		};
		const market = mapMarket(raw, geo, path);
		assert.equal(market.month, 'Nov 2026');
		assert.deepEqual(market.tiles, [
			{ label: 'Median list price', value: '$450,001' },
			{ label: 'Median price / sqft', value: '$250' },
			{ label: 'Homes for sale', value: '1,234' },
			{ label: 'Median days on market', value: '42' },
		]);
		assert.ok(!JSON.stringify(market).includes('3.2'));
	});

	test('missing numbers drop their tile and FAQ entry (no NaN)', () => {
		const raw = {
			dailyCityStatisticsList: [{ monthYear: '2026/11', allTypeMedianListPrice: 400000 }],
		};
		const market = mapMarket(raw, geo, path);
		assert.deepEqual(
			market.tiles.map((tile) => tile.label),
			['Median list price'],
		);
		assert.equal(market.faq.length, 1);
		assert.doesNotMatch(JSON.stringify(market), /NaN/);
	});

	test('price links search the geo the numbers describe', () => {
		const raw = { dailyZipcodeStatisticsList: [stat('2026/11', 400000)] };
		assert.equal(mapMarket(raw, geo, path).priceLinks[0].href, '/property/tx/78704?price=_300000');
	});

	test('price links use the filter URL format price=_max', () => {
		const raw = { dailyCityStatisticsList: [stat('2026/11', 400000)] };
		assert.deepEqual(mapMarket(raw, geo, path).priceLinks, [
			{ text: 'Under $300K', href: '/property/tx/austin?price=_300000' },
			{ text: 'Under $400K', href: '/property/tx/austin?price=_400000' },
			{ text: 'Under $600K', href: '/property/tx/austin?price=_600000' },
		]);
	});

	test('FAQ fills templates; change is first vs last month', () => {
		const up = mapMarket(
			{ dailyCityStatisticsList: [stat('2026/06', 400000), stat('2026/11', 440000)] },
			geo,
			path,
		);
		assert.equal(
			up.faq[0].a,
			'The median list price in Austin is $440,000 as of Nov 2026, up 10% over the last 6 months.',
		);
		assert.equal(up.faq[0].q, 'How much does a home cost in Austin?');
		const flat = mapMarket({ dailyCityStatisticsList: [stat('2026/11', 400000)] }, geo, path);
		assert.match(flat.faq[0].a, /unchanged/);
		for (const item of flat.faq) {
			assert.doesNotMatch(item.q + item.a, /[{}]/);
		}
	});

	test('missing list price (placeholder geo) → null', () => {
		const raw = { dailyCityStatisticsList: [stat('2026/11', 0)] };
		assert.equal(mapMarket(raw, geo, path), null);
	});
});

describe('mapTrends', () => {
	const raw = {
		dailyCityStatisticsList: [
			'2026/06',
			'2026/07',
			'2026/08',
			'2026/09',
			'2026/10',
			'2026/11',
			'2026/12',
		].map((month, index) => stat(month, 400000 + index * 10000)),
		dailyZipcodeStatisticsList: [stat('2026/11', 800000, { allTypeMedianDom: 0 })],
	};

	test('last 6 months per geo line, bar width against the metric max', () => {
		const blocks = mapTrends(raw, geo);
		const price = blocks.find((block) => block.title === 'Median list price');
		assert.deepEqual(
			price.lines.map((line) => line.label),
			['78704', 'Austin'],
		);
		const city = price.lines[1];
		assert.equal(city.rows.length, 6);
		assert.equal(city.rows[0].month, 'Jul');
		assert.equal(city.rows[5].value, '$460,000');
		assert.equal(price.lines[0].rows[0].percent, 100);
		assert.equal(city.rows[5].percent, 57);
	});

	test('missing values are left out', () => {
		const dom = mapTrends(raw, geo).find((block) => block.title === 'Days on market');
		assert.deepEqual(
			dom.lines.map((line) => line.label),
			['Austin'],
		);
	});

	test('no data → null', () => {
		assert.equal(mapTrends(null, geo), null);
		assert.equal(mapTrends({}, geo), null);
	});
});
