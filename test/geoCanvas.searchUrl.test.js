/**
 * 500 generated queries in many formats (word order, casing, punctuation, number styles,
 * synonyms) → the search URL the canvas links to. Each case comes from a spec (place + filter);
 * the expected URL is the status path word plus getQueryStringByFilter, so only the parser is tested.
 * Seeded: the same 500 queries every run.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadIndex } from '../server/geoCanvas/replay.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { buildFilterLinks } from '../helpers/geoCanvas/filterLinks.ts';
import { getQueryStringByFilter } from '../helpers/filter.ts';

const COUNT = 500;
let seed = 20261220;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (list) => list[Math.floor(rand() * list.length)];

// [path, ways to write it]
const PLACES = [
	['tx/austin', ['austin tx', 'Austin, TX', 'austin texas', 'Austin TX']],
	['tx/dallas', ['dallas tx', 'Dallas, Texas']],
	['tx/houston', ['houston tx', 'Houston TX']],
	['tx/san-antonio', ['san antonio tx', 'San Antonio, TX']],
	['tx/round-rock', ['round rock tx', 'Round Rock, Texas']],
	['tx/plano', ['plano tx', 'Plano, TX']],
	['fl/miami', ['miami fl', 'Miami, FL', 'miami florida']],
	['fl/tampa', ['tampa fl', 'Tampa, Florida']],
	['wa/seattle', ['seattle wa', 'Seattle, WA']],
	['co/denver', ['denver co', 'Denver, Colorado']],
	['az/phoenix', ['phoenix az', 'Phoenix, AZ']],
	['ga/atlanta', ['atlanta ga', 'Atlanta, GA']],
	['nc/charlotte', ['charlotte nc', 'Charlotte, NC']],
	['nv/las-vegas', ['las vegas nv', 'Las Vegas, NV']],
	['tn/nashville', ['nashville tn', 'Nashville, TN']],
	['tx', ['texas', 'Texas']],
	['fl', ['florida', 'Florida']],
	['tx/78701', ['78701']],
];

// [filter, ways to write it]
const TYPES = [
	[{}, ['homes', 'properties', 'real estate']],
	[{ propertyTypes: ['single_family'] }, ['house', 'houses', 'single family homes']],
	[{ propertyTypes: ['condo'] }, ['condo', 'condos', 'apartment', 'apartments']],
	[{ propertyTypes: ['townhouse'] }, ['townhouse', 'townhouses', 'townhomes']],
	[{ propertyTypes: ['land'] }, ['land', 'lots']],
	[{ propertyTypes: ['multi_family'] }, ['duplex', 'multi family homes']],
	[{ propertyTypes: ['mobile'] }, ['mobile homes', 'manufactured homes']],
];
const SALE = ['for sale', '', 'to buy'];
const RENT = ['for rent', 'rentals', 'to rent', 'for lease'];
const SOLD = ['recently sold', 'sold'];
const BEDS = [
	(n) => `${n} bed`,
	(n) => `${n} beds`,
	(n) => `${n}br`,
	(n) => `${n} bedroom`,
	(n) => `${n}+ beds`,
	(n) => `at least ${n} bedrooms`,
];
const BATHS = [(n) => `${n} bath`, (n) => `${n} baths`, (n) => `${n}ba`, (n) => `${n} bathroom`];
const k = (n) => (n >= 1e6 ? `${n / 1e6}m` : `${n / 1e3}k`);
const money = [
	(n) => k(n),
	(n) => `$${k(n)}`,
	(n) => `$${n.toLocaleString('en-US')}`,
	(n) => `${n}`,
];
const MAX = ['under', 'below', 'less than', 'max', 'no more than'];
const MIN = ['over', 'above', 'more than', 'at least', 'min'];
const BUY_PRICES = [
	150000, 200000, 250000, 300000, 400000, 450000, 500000, 750000, 1000000, 1500000,
];
const RENT_PRICES = [1200, 1500, 1800, 2000, 2500, 3000];

function makeCase() {
	const [path, placeWays] = pick(PLACES);
	const [typeFilter, typeWays] = pick(TYPES);
	const status = pick(['sale', 'sale', 'rent', 'sold']);
	const filter = { ...typeFilter };
	const parts = { type: pick(typeWays), place: pick(placeWays) };
	if (status === 'rent') {
		filter.searchPropertyStatus = 'FOR_RENT';
		parts.status = pick(RENT);
	} else if (status === 'sold') {
		filter.searchPropertyStatus = 'INACTIVE';
		parts.pre = pick(SOLD);
	} else parts.status = pick(SALE);
	const land = typeFilter.propertyTypes?.[0] === 'land';
	if (!land && rand() < 0.5) {
		filter.minBed = 1 + Math.floor(rand() * 5);
		parts.bed = pick(BEDS)(filter.minBed);
		if (rand() < 0.5) {
			filter.minBath = 1 + Math.floor(rand() * 3);
			parts.bath = pick(BATHS)(filter.minBath);
		}
	}
	const prices = status === 'rent' ? RENT_PRICES : BUY_PRICES;
	const p = rand();
	if (p < 0.25) {
		filter.maxPrice = pick(prices);
		parts.price = `${pick(MAX)} ${pick(money)(filter.maxPrice)}`;
	} else if (p < 0.4) {
		filter.minPrice = pick(prices);
		parts.price = `${pick(MIN)} ${pick(money)(filter.minPrice)}`;
	} else if (p < 0.5) {
		const [a, b] = [pick(prices), pick(prices)].sort((x, y) => x - y);
		if (a !== b) {
			Object.assign(filter, { minPrice: a, maxPrice: b });
			const m = pick(money);
			parts.price = pick([
				`between ${m(a)} and ${m(b)}`,
				`${m(a)}-${m(b)}`,
				`from ${m(a)} to ${m(b)}`,
			]);
		}
	}
	const home = [parts.pre, parts.bed, parts.bath, parts.type, parts.status]
		.filter(Boolean)
		.join(' ');
	const where = pick(['in ', 'near ', '', 'around ']) + parts.place;
	let q = pick([
		() => [home, where, parts.price],
		() => [home, parts.price, where],
		() => [where, home, parts.price],
	])()
		.filter(Boolean)
		.join(' ');
	const casing = rand();
	if (casing < 0.15) q = q.toUpperCase();
	else if (casing < 0.3) q = q.replace(/\b[a-z]/g, (c) => c.toUpperCase());
	if (rand() < 0.1) q += pick(['?', '.', '!']);
	// sold and rentals are a path word, the other filters the query
	const { searchPropertyStatus, ...rest } = filter;
	const word = { FOR_RENT: '/rentals', INACTIVE: '/sold' }[searchPropertyStatus] || '';
	const query = getQueryStringByFilter(rest);
	return { q, url: `/property/${path}${word}${query ? `?${query}` : ''}` };
}

const cases = [];
const seen = new Set();
while (cases.length < COUNT) {
	const c = makeCase();
	if (seen.has(c.q)) continue;
	seen.add(c.q);
	cases.push(c);
}

let index;
before(async () => {
	index = await loadIndex();
});

function searchUrl(q) {
	const parsed = extractQuery(q, null, index);
	const geo = parsed.chips.find((c) => !c.supersededBy && c.kind === 'place')?.geo || null;
	const url = buildFilterLinks(parsed, geo, null)[0]?.href || '';
	// Sort rides on some type words ("new construction"); this test checks place + filter only.
	return url.replace(/&?(sort|order)=[^&]*/g, '').replace(/\?$/, '');
}

for (const { q, url } of cases) {
	test(`search url: ${q}`, () => assert.equal(searchUrl(q), url));
}

// Feedback 2026-12-20: "new build after 2025" is a year bound, not the new construction flag.
test('search url: new build after year', () =>
	assert.equal(
		searchUrl('search new build after 2025 nearby austin 3b 2b'),
		'/property/tx/austin?bed=3_&bath=2_&year=2025_',
	));

test('a question about any house is the plain city search', async () => {
	const index = await loadIndex();
	for (const q of [
		'Is there a house closer to Austin?',
		'Is there any house near Austin?',
		'Are there houses close to Austin?',
		'Are there any houses near Austin?',
	]) {
		const parsed = extractQuery(q, null, index);
		const geo = parsed.chips.find((c) => c.kind === 'place' && !c.supersededBy)?.geo;
		assert.deepEqual(
			buildFilterLinks(parsed, geo).map((l) => l.href),
			['/property/tx/austin'],
			q,
		);
	}
});
