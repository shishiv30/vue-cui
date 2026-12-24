import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchPoisByName, anchorName } from '../helpers/poiSearch.ts';
import { POI_ANCHOR_ALIASES, POI_EMPLOYERS } from '../helpers/poiCategories.ts';
import { allPoiRows } from '../server/utils/poiRows.ts';

// Named-anchor coverage of data/poi (workplace search: "I work at Apple").
const all = allPoiRows();
const packs = [...new Set(all.map((r) => r.state))].map((state) => ({
	state,
	rows: all.filter((r) => r.state === state),
}));
const same = (a, b) => anchorName(a) === anchorName(b);

test('every state: the first 1000 anchors are found top 1 by their own name', () => {
	const misses = [];
	for (const { state, rows } of packs) {
		for (const r of rows.slice(0, 1000)) {
			// A popular employer's name goes to its HQ / researched office (next tests), not here.
			if (POI_EMPLOYERS[anchorName(r.name)]) continue;
			const hit = searchPoisByName(rows, r.name, undefined, 1)[0];
			if (!hit || (!same(hit.name, r.name) && !hit.id.startsWith('curated:')))
				misses.push(`${state} ${r.name} -> ${hit?.name}`);
		}
	}
	assert.deepEqual(misses, []);
});

test('every alias names a row', () => {
	const missing = Object.keys(POI_ANCHOR_ALIASES).filter(
		(a) => !searchPoisByName(all, a, undefined, 1).length,
	);
	assert.deepEqual(missing, []);
});

test('popular employers: no place typed → a site in the HQ city', () => {
	const wrong = [];
	for (const [name, hq] of Object.entries(POI_EMPLOYERS)) {
		const hit = searchPoisByName(all, name, undefined, 1)[0];
		if (`${hit?.city} ${hit?.state}`.toLowerCase() !== hq.toLowerCase())
			wrong.push(`${name} -> ${hit?.name} ${hit?.city} ${hit?.state}`);
	}
	assert.deepEqual(wrong, []);
});

test('apple → Cupertino', () => {
	const hit = searchPoisByName(all, 'apple', undefined, 1)[0];
	assert.equal(`${hit.city} ${hit.state}`, 'Cupertino CA');
});

test('curated offices are in the packs and rank first', () => {
	const curated = all.filter((r) => r.id.startsWith('curated:'));
	assert.ok(curated.length > 100, `curated rows ${curated.length}`);
	const hit = searchPoisByName(all, 'nvidia', undefined, 1)[0];
	assert.ok(hit.id.startsWith('curated:nvidia:'), hit.name);
});

test('employer site nearest the user; HQ without a location', async () => {
	const { searchNearestPoiByName } = await import('../helpers/poiSearch.ts');
	const site = (name, near) => {
		const r = searchNearestPoiByName(all, name, near);
		return `${r.city} ${r.state}`;
	};
	assert.equal(site('spacex'), 'Hawthorne CA');
	assert.equal(site('spacex', { lat: 31.55, lng: -97.15 }), 'McGregor TX'); // Waco
	assert.equal(site('deere', { lat: 42.5, lng: -92.34 }), 'Waterloo IA');
	assert.equal(site('stellantis', { lat: 41.65, lng: -83.54 }), 'Toledo OH');
	assert.equal(site('t-mobile', { lat: 38.95, lng: -94.67 }), 'Overland Park KS');
});

test('searchPoiById: a `?poi[]=` id resolves to its pack row', async () => {
	const { searchPoiById } = await import('../server/utils/poiRows.ts');
	assert.equal(searchPoiById('curated:nvidia:3')?.city, 'Austin');
	assert.equal(searchPoiById('nope'), null);
});

test('Movoto, OJO Labs and Lower resolve to their curated office', async () => {
	const { allPoiRows } = await import('../server/utils/poiRows.ts');
	const { searchNearestPoiByName, parsePoiQuery } = await import('../helpers/poiSearch.ts');
	const name = parsePoiQuery(
		'I work at lower llc I want to buy a home closer to my office',
		[],
	).name;
	assert.equal(name, 'lower llc');
	const q = 'I work for movoto want to buy a house closer to my office';
	assert.equal(parsePoiQuery(q, []).name, 'movoto');
	for (const [n, id] of [
		[name, 'curated:lower:1'],
		['ojolabs', 'curated:ojo:1'],
		['movoto', 'curated:movoto:1'],
	]) {
		assert.equal(searchNearestPoiByName(allPoiRows(), n)?.id, id);
	}
});
