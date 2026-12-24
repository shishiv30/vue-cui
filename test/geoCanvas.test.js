import { test } from 'node:test';
import assert from 'node:assert/strict';
import { benchChips, extractQuery, parseAmount, hasSignal } from '../helpers/geoCanvas/extract.ts';
import { editDistance } from '../helpers/editDistance.ts';
import { createQueryMachine } from '../client/src/components/geoCanvas/queryMachine.ts';
import { orderLayout } from '../client/src/components/geoCanvas/projection.ts';
import { buildFilterLinks } from '../helpers/geoCanvas/filterLinks.ts';
import { getFilterByQuery, mergeFilter } from '../helpers/filter.ts';
import {
	buildGeoIndex,
	searchGeoByText,
	searchParentsByGeo,
	unpackGeoRows,
} from '../helpers/geoQuery.ts';

// A tiny offline index: the extractor resolves places in it.
const geoIndex = buildGeoIndex([
	...unpackGeoRows('TX', [
		[0, 'Texas', 'tx', 31, -99, 29000000, ''],
		[1, 'Travis County', 'tx/travis-county', 30.3, -97.8, 1290000, ''],
		[2, 'Austin', 'tx/austin', 30.27, -97.74, 961855, 'Travis County'],
		[2, 'Dallas', 'tx/dallas', 32.78, -96.8, 1300000, 'Dallas County'],
	]),
	...unpackGeoRows('CA', [
		[0, 'California', 'ca', 37, -120, 39000000, ''],
		[2, 'San Luis Obispo', 'ca/san-luis-obispo', 35.28, -120.66, 47000, 'San Luis Obispo County'],
	]),
]);

test('extract: keywords, metrics, dimensions, corrections; raw kept', () => {
	const raw = 'best school districs near austn with high home value';
	const p = extractQuery(raw, null, geoIndex);
	assert.equal(p.rawQuery, raw);
	assert.equal(p.normalizedQuery, 'best school districts near austin with high home value');
	assert.deepEqual(
		p.chips.map((c) => [c.kind, c.label]),
		[
			['dimension', 'Best'],
			['metric', 'School District'],
			['dimension', 'Near'],
			['place', 'Austin, TX'],
			['dimension', 'High'],
			['metric', 'Home Value'],
		],
	);
	assert.equal(p.intent.value, 'Best');
	assert.deepEqual(
		p.corrections.map((c) => c.corrected),
		['districts', 'austin'],
	);
	const place = p.chips.find((c) => c.kind === 'place');
	assert.equal(raw.slice(place.start, place.end), 'austn');
	assert.equal(place.level, 'fuzzy');
});

test('extract: ranges, property types and multi-word places', () => {
	const p = extractQuery('condos under 500k in san luis obispo, ca', null, geoIndex);
	assert.deepEqual(
		p.dimensions.map((d) => d.filter),
		[{ propertyType: ['condo'] }, { price: { max: 500000 } }],
	);
	assert.deepEqual(
		p.entities.map((e) => e.value),
		['San Luis Obispo, CA'],
	);
	const beds = extractQuery('3 beds dallas for rent', null, geoIndex);
	assert.deepEqual(
		beds.dimensions.map((d) => d.filter),
		[{ bed: { min: 3 } }, { propertyStatus: 'rental' }],
	);
	assert.equal(parseAmount('$1.2m'), 1200000);
	assert.equal(editDistance('austn', 'austin'), 1);
});

test('extract: rent before a home type is Rental; POI typo still finds the kind', () => {
	const q = extractQuery('show some rent house closer to hospitial in austin tx');
	assert.ok(!q.chips.some((c) => c.metric?.key === 'rent' && !c.supersededBy));
	assert.ok(q.chips.some((c) => c.dimension?.value === 'rental'));
	const poi = q.chips.find((c) => c.dimension?.type === 'poi');
	assert.deepEqual(poi.dimension.poi.categoryIds, ['hospital']);
	assert.ok(extractQuery('rent in austin tx').chips.some((c) => c.metric?.key === 'rent'));
});

test('extract: POS tags drop verbs from places', () => {
	const raw = 'looking homes austin';
	const tags = [{ start: 0, end: 7, pos: 'VERB', lemma: 'look' }];
	assert.deepEqual(
		extractQuery(raw, tags, geoIndex).entities.map((e) => e.value),
		['Austin, TX'],
	);
});

test('machine: debounce, stale results dropped', async () => {
	const phases = [];
	const ran = [];
	const m = createQueryMachine({
		debounceMs: 20,
		onPhase: (p) => phases.push(p),
		async run(text, ctx) {
			ctx.phase('converting');
			if (!(await ctx.wait(30))) return;
			ran.push(text);
			ctx.phase('completed');
		},
	});
	m.input('aus');
	await new Promise((r) => setTimeout(r, 30)); // debounce fired, run in flight
	m.input('austin'); // stale-out the first run
	m.submit();
	await new Promise((r) => setTimeout(r, 80));
	assert.deepEqual(ran, ['austin']);
	assert.equal(phases.at(-1), 'completed');
});

test('projection: order layout is centered, north on top, west on the left', () => {
	const box = { x: 0, y: 0, w: 400, h: 200 };
	const opt = { maxGapX: 180, maxGapY: 110, aspect: 1.6 };
	const [one] = orderLayout([{ lat: 30, lng: -97 }], box, opt);
	assert.deepEqual(one, { x: 200, y: 100 });
	const pts = orderLayout(
		[
			{ lat: 30, lng: -97 },
			{ lat: 45, lng: -120 },
			{ lat: 31, lng: -80 },
		],
		box,
		opt,
	);
	assert.ok(pts[1].y < pts[0].y, 'north is up');
	assert.ok(pts[0].x < pts[2].x, 'west is left');
	for (const p of pts) assert.ok(p.x >= 0 && p.x <= 400 && p.y >= 0 && p.y <= 200);
});

test('filter links: only real filters link; median from profile', () => {
	const geo = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
	const p = extractQuery('condos in austin with high home value', null, geoIndex);
	const none = buildFilterLinks(p, geo);
	assert.equal(none.find((l) => l.label.includes('Home Value')).href, null);
	const links = buildFilterLinks(p, geo, { realEstateMarket: { medianHomeValue: 555300 } });
	assert.ok(links.some((l) => l.href === '/property/tx/austin?propertyType%5B%5D=condo'));
	assert.ok(links.some((l) => l.href?.includes('price=555300_')));
	assert.equal(links[0].id, 'all');
	// The listing page reads every link back into the same filter.
	const all = new URL(links[0].href, 'http://x');
	const query = {};
	for (const [k, v] of all.searchParams) query[k] = query[k] ? [].concat(query[k], v) : v;
	const filter = getFilterByQuery(query);
	assert.equal(all.pathname, '/property/tx/austin');
	assert.deepEqual(filter.propertyType, ['condo']);
	assert.equal(filter.price.min, 555300);
});

test('geo anchor and parents', () => {
	const index = buildGeoIndex([
		...unpackGeoRows('TX', [
			[0, 'Texas', 'tx', 31, -99, 29000000, ''],
			[1, 'Travis County', 'tx/travis-county', 30.3, -97.8, 1290000, ''],
			[2, 'Austin', 'tx/austin', 30.27, -97.74, 961855, 'Travis County'],
		]),
	]);
	const austin = searchGeoByText(index, 'austin');
	assert.equal(austin.path, 'tx/austin');
	assert.deepEqual(
		searchParentsByGeo(index, austin).map((g) => g.path),
		['tx/travis-county', 'tx'],
	);
});

test('tokens: estimate and saved', async () => {
	const { estimateTokens, tokenStats } =
		await import('../client/src/components/geoCanvas/tokens.ts');
	assert.equal(estimateTokens('Austin, TX'), 3);
	const s = tokenStats('best school districs near austn with high home value', ['Austin, TX']);
	assert.equal(s.sentTokens, 3);
	assert.ok(s.rawTokens > s.sentTokens);
	assert.equal(s.saved, s.rawTokens - 3);
	assert.equal(tokenStats('', []).pct, 0);
});

test('signal gate: noise stays silent, a place wakes it', () => {
	const noise = extractQuery(
		'ok so um yesterday i was like really tired lol whatever',
		null,
		geoIndex,
	);
	assert.equal(hasSignal(noise), false);
	const metricOnly = extractQuery('cheap homes with high home value', null, geoIndex);
	assert.equal(hasSignal(metricOnly), false);
	assert.equal(hasSignal(extractQuery('blah blah lol austin', null, geoIndex)), true);
});

test('learned prior: a picked place wins over an equal one', () => {
	const places = (prior) =>
		extractQuery('austin or dallas', null, geoIndex, prior)
			.chips.filter((c) => c.kind === 'place')
			.map((c) => c.geo.name);
	assert.deepEqual(places().sort(), ['Austin', 'Dallas']);
	assert.deepEqual(
		places((g) => (g.name === 'Austin' ? 2 : 0)),
		['Austin'],
	);
});

test('filters: shorthand rooms and price spans from the whitelist', () => {
	const filters = (q) =>
		benchChips(extractQuery(q, null, geoIndex))
			.filter((c) => c.kind === 'dimension')
			.map((c) => c.dimension.filter);
	assert.deepEqual(filters('2b 2b condo in austin'), [
		{ bed: { min: 2 } },
		{ bath: { min: 2 } },
		{ propertyType: ['condo'] },
	]);
	assert.deepEqual(filters('austin 3bd2ba'), [{ bed: { min: 3 }, bath: { min: 2 } }]);
	assert.deepEqual(filters('austin 3x2 300k-500k'), [
		{ bed: { min: 3 }, bath: { min: 2 } },
		{ price: { min: 300000, max: 500000 } },
	]);
	assert.deepEqual(filters('4br duplex near austin'), [
		{ bed: { min: 4 } },
		{ propertyType: ['multi_family'] },
	]);
});

test('bench: only places, whitelisted filters and profile metrics', () => {
	const labels = benchChips(
		extractQuery('best homes near austin city with high home value', null, geoIndex),
	).map((c) => c.label);
	assert.deepEqual(labels, ['Austin, TX', 'Home Value']);
});

test('filters: keyword → filter cases (fixture table)', async () => {
	const { FILTER_CASES } = await import('./fixtures/geoCanvasFilters.js');
	const fails = [];
	for (const c of FILTER_CASES) {
		const dims = benchChips(extractQuery(c.q, null, geoIndex))
			.filter((x) => x.kind === 'dimension' && !x.supersededBy)
			.map((x) => x.dimension);
		// sort rides on some intents; test/geoCanvas.sort.test.js covers it
		const { sort, order, ...filter } = mergeFilter({}, ...dims.map((d) => d.filter || {}));
		const intents = dims.filter((d) => d.type === 'intent').map((d) => d.value);
		try {
			assert.deepEqual(filter, c.filter);
			assert.deepEqual(intents, c.intents || []);
		} catch {
			fails.push(`${c.q} → ${JSON.stringify(filter)} ${JSON.stringify(intents)}`);
		}
	}
	assert.deepEqual(fails, []);
});

test('filter links: intents derive price from the profile median', () => {
	const geo = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
	const profile = { realEstateMarket: { medianHomeValue: 555300 } };
	const links = buildFilterLinks(
		extractQuery('cheap austin close to downtown', null, geoIndex),
		geo,
		profile,
	);
	assert.ok(links.some((l) => l.href === '/property/tx/austin?price=_555300&sort=price&order=asc'));
	assert.ok(
		links.some(
			(l) => l.label.includes('Near Center') && l.href === null && l.note.includes('needs'),
		),
	);
});

test('filter links: one chip per wish, no empty "For Sale" link', () => {
	const geo = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
	const parsed = extractQuery('austin tx home for sale at 3b 2b', null, geoIndex);
	assert.equal(parsed.chips.filter((c) => c.label === 'For Sale').length, 1);
	assert.deepEqual(
		buildFilterLinks(parsed, geo).map((l) => l.href),
		[
			'/property/tx/austin?bed=3_&bath=2_',
			'/property/tx/austin?bed=3_',
			'/property/tx/austin?bath=2_',
		],
	);
});

test('bench: school words are one keyword; a school name is not a place', () => {
	const bench = (q) => benchChips(extractQuery(q, null, geoIndex)).map((c) => c.label);
	assert.deepEqual(bench('I want to find a house closer to Elsa England Elementary School'), [
		'Single Family',
		'Elsa England Elementary School',
	]);
	assert.deepEqual(bench('I want to find a house in austin tx with rate > 8 middle school'), [
		'Single Family',
		'Austin, TX',
		'Middle School \u00b7 8+',
	]);
	assert.deepEqual(bench('homes near good elementary schools in Austin TX'), [
		'Elementary School \u00b7 8+',
		'Austin, TX',
	]);
	assert.deepEqual(bench('house in Austin TX near Plano High School'), [
		'Single Family',
		'Austin, TX',
		'Plano High School',
	]);
});

test('bench: POI words are one keyword; places stay', () => {
	const bench = (q) => benchChips(extractQuery(q, null, geoIndex)).map((c) => c.label);
	assert.deepEqual(bench('homes near Google in Mountain View CA'), [
		'Near Google \u00b7 3 mi',
		'California',
	]);
	assert.deepEqual(bench('homes near a gym in Austin TX'), ['Near Gyms \u00b7 1 mi', 'Austin, TX']);
	assert.deepEqual(bench('walk to Whole Foods Austin TX'), [
		'Near Whole Foods \u00b7 1 mi',
		'Austin, TX',
	]);
	assert.deepEqual(bench('house near my office at Apple Park'), [
		'Single Family',
		'Near Apple Park \u00b7 3 mi',
	]);
});
