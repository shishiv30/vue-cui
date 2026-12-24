import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLocator, searchGeoByPoint, toPoint } from '../server/utils/searchGeoByPoint.js';
import config from '../server/config.js';
import { initialGeoData } from '../data/index.js';

/** Google polyline of a square, `[south, west, north, east]`. */
function square([s, w, n, e]) {
	let out = '';
	let last = [0, 0];
	for (const point of [
		[s, w],
		[s, e],
		[n, e],
		[n, w],
	]) {
		point.forEach((value, i) => {
			const next = Math.round(value * 1e5);
			let v = next - last[i] < 0 ? ~((next - last[i]) << 1) : (next - last[i]) << 1;
			for (; v >= 32; v >>= 5) out += String.fromCharCode((32 | (v & 31)) + 63);
			out += String.fromCharCode(v + 63);
			last[i] = next;
		});
	}
	return out;
}

let dir;
let search;
before(async () => {
	await initialGeoData();
	dir = mkdtempSync(path.join(os.tmpdir(), 'locate-'));
	const write = (key, box) => writeFileSync(path.join(dir, key), JSON.stringify([square(box)]));
	write('state-tx', [29, -99, 32, -96]);
	write('county-travis-county-tx', [30, -98, 31, -97]);
	write('city-austin-travis-county-tx', [30.1, -97.9, 30.5, -97.5]);
	// A town inside Austin: outer rings only, so both match.
	write('city-pflugerville-travis-county-tx', [30.4, -97.7, 30.45, -97.6]);
	write('zipcode-78701', [30.2, -97.8, 30.3, -97.7]);
	write('zipcode-78660', [30.3, -97.8, 30.6, -97.5]);
	search = createLocator(dir);
	await search.warm();
});
after(() => rmSync(dir, { recursive: true, force: true }));

test('every kind holding the point; zip is the best', async () => {
	const found = await search(30.25, -97.75);
	assert.equal(found.exact, true);
	assert.equal(found.state.path, 'tx');
	assert.equal(found.county.path, 'tx/travis_county');
	assert.equal(found.city.path, 'tx/austin');
	assert.equal(found.zipcode.path, 'tx/78701');
	assert.equal(found.neighborhood, null);
	assert.equal(found.best, found.zipcode);
	assert.equal(typeof found.city.lat, 'number');
});

test('a town inside a city: the smallest area wins', async () => {
	assert.equal((await search(30.42, -97.65)).city.path, 'tx/pflugerville');
});

test('no city is a real answer', async () => {
	const found = await search(30.8, -97.2);
	assert.equal(found.city, null);
	assert.equal(found.county.path, 'tx/travis_county');
	assert.equal(found.best, found.county);
	assert.equal(found.exact, true);
});

test('border: just in and just out', async () => {
	assert.equal((await search(30.25, -97.50001)).city.path, 'tx/austin');
	assert.equal((await search(30.25, -97.49999)).city, null);
});

test('off the map and bad input are null', async () => {
	assert.equal(await search(0, 0), null);
	assert.equal(await search(NaN, -97), null);
});

test('a big city beside a small one gives the big one', async () => {
	// Nearer to the center of Pflugerville, inside the shape of Austin only.
	const byCenter = await createLocator(path.join(dir, 'missing'))(30.46, -97.62);
	assert.equal(byCenter.city.path, 'tx/pflugerville');
	assert.equal((await search(30.46, -97.62)).city.path, 'tx/austin');
});

test('index not ready: nearest centers at once, boundaries after', async () => {
	const fresh = createLocator(dir);
	assert.equal((await fresh(30.25, -97.75)).exact, false);
	await fresh.warm();
	assert.equal((await fresh(30.25, -97.75)).exact, true);
});

test('toPoint: 3 decimals, bad input is null', () => {
	assert.deepEqual(toPoint({ lat: '30.267153', lng: '-97.743057' }), {
		lat: 30.267,
		lng: -97.743,
	});
	for (const bad of [
		{},
		{ lat: 'x', lng: '1' },
		{ lat: '91', lng: '0' },
		{ lat: ['1'], lng: '1' },
	]) {
		assert.equal(toPoint(bad), null);
	}
});

test('no boundary folder: nearest centers, not exact', async () => {
	const found = await createLocator(path.join(dir, 'missing'))(30.2672, -97.7431);
	assert.equal(found.exact, false);
	assert.equal(found.city.path, 'tx/austin');
});

test(
	'local boundary files: downtown Austin',
	{ skip: !existsSync(config.geoBoundaryDir) },
	async () => {
		await searchGeoByPoint.warm();
		const found = await searchGeoByPoint(30.2672, -97.7431);
		assert.equal(found.exact, true);
		assert.equal(found.city.path, 'tx/austin');
		assert.equal(found.zipcode.path, 'tx/78701');
	},
);
