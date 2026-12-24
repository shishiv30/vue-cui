/** The state of a US point without boundary files: server without them, and an offline browser. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { createLocator } from '../server/utils/searchGeoByPoint.ts';
import {
	searchBundledBoundaryByKey,
	searchStateBoundaryRows,
} from '../server/utils/searchBoundaryFile.ts';
import { searchBoundaryByKey } from '../server/utils/geoBoundary.ts';
import { getGeoIndex } from '../helpers/geoIndex.ts';
import { searchGeoItemByPoint } from '../client/src/utils/userLocation.ts';
import { searchNearestCityByPoint } from '../helpers/ip.ts';

const NO_FILES = '/nonexistent-boundary-dir';
const US = {
	'Kansas City KS': [39.114, -94.627, 'KS'],
	'Kansas City MO': [39.0997, -94.5786, 'MO'],
	'Texarkana TX': [33.425, -94.048, 'TX'],
	'Texarkana AR': [33.44, -94.03, 'AR'],
	'Bristol TN': [36.59, -82.19, 'TN'],
	'Bristol VA': [36.605, -82.18, 'VA'],
	Cincinnati: [39.1031, -84.512, 'OH'],
	Covington: [39.0837, -84.5086, 'KY'],
	Portland: [45.5152, -122.6784, 'OR'],
	'Vancouver WA': [45.6387, -122.6615, 'WA'],
	'Tahoe CA': [38.94, -119.98, 'CA'],
	'Tahoe NV': [38.96, -119.94, 'NV'],
	Detroit: [42.3314, -83.0458, 'MI'],
	'El Paso': [31.7619, -106.485, 'TX'],
	'Key West': [24.5551, -81.78, 'FL'],
	Marathon: [24.713, -81.0942, 'FL'],
	Ocracoke: [35.1122, -75.9784, 'NC'],
	'Boston shore': [42.3604, -71.0489, 'MA'],
	'San Francisco pier': [37.8087, -122.4098, 'CA'],
	Juneau: [58.3019, -134.4197, 'AK'],
	Nome: [64.5011, -165.4064, 'AK'],
	Kauai: [21.9811, -159.3711, 'HI'],
	Washington: [38.9072, -77.0369, 'DC'],
	'San Juan': [18.4655, -66.1057, 'PR'],
};
const FOREIGN = {
	Toronto: [43.6532, -79.3832],
	Windsor: [42.3149, -83.0364],
	Tijuana: [32.5149, -117.0382],
	Vancouver: [49.2827, -123.1207],
	Juarez: [31.7389, -106.4856],
	'Niagara Falls ON': [43.0896, -79.0849],
};

const locate = createLocator(NO_FILES);
let rows;
before(async () => {
	await initialGeoData();
	rows = await searchStateBoundaryRows(getGeoData().state, searchBundledBoundaryByKey);
});

test('the repo keeps all 56 state shapes', () => {
	assert.equal(rows.length, 56);
});

test('a state boundary answers without files', async () => {
	assert.ok((await searchBoundaryByKey('state-ks'))?.length);
});

for (const [name, [lat, lng, state]] of Object.entries(US)) {
	test(`no files: ${name} is ${state}`, async () => {
		const found = await locate(lat, lng);
		assert.equal(found.state.state, state);
		assert.equal(found.exact, false);
		assert.ok(!found.city || found.city.state === state, 'city of the same state');
	});
}

for (const [name, [lat, lng]] of Object.entries(FOREIGN)) {
	test(`no files: ${name} is outside`, async () => {
		assert.equal(await locate(lat, lng), null);
	});
}

test('far from every city: the state alone', async () => {
	const found = await locate(69, -154);
	assert.deepEqual([found.state.state, found.city, found.best.type], ['AK', null, 'state']);
});

test('the state is right before the index is built', async () => {
	const found = await createLocator(NO_FILES)(39.114, -94.627);
	assert.equal(found.state.state, 'KS');
});

/** The browser: `/api/geo/locate` fails or says no; the shapes come from the cache or API. */
async function searchInBrowser(point, locateAnswer) {
	const real = globalThis.fetch;
	globalThis.fetch = async (url) => {
		if (String(url).startsWith('/api/geo/state-boundaries')) {
			return Response.json({ states: rows });
		}
		if (locateAnswer) return locateAnswer();
		throw new Error('offline');
	};
	try {
		return await searchGeoItemByPoint(getGeoIndex(), point[0], point[1]);
	} finally {
		globalThis.fetch = real;
	}
}

test('offline browser: the nearest center inside the state', async () => {
	assert.equal((await searchInBrowser([39.114, -94.627])).state, 'KS');
	assert.equal(await searchInBrowser([43.6532, -79.3832]), null);
	assert.equal((await searchInBrowser([69, -154])).type, 'state');
});

test('the API says not found: no offline guess', async () => {
	const notFound = () =>
		Response.json({ error: { code: 'not_found', message: '' } }, { status: 404 });
	assert.equal(await searchInBrowser([39.114, -94.627], notFound), null);
});

test('IP point: the nearest city of the given state only', () => {
	const city = searchNearestCityByPoint(39.114, -94.627, getGeoIndex(), 'KS');
	assert.equal(city.state, 'KS');
});
