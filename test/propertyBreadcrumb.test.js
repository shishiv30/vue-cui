import { describe, test, before } from 'node:test';
import assert from 'node:assert/strict';
import { getGeoData, initialGeoData } from '../data/index.js';
import { getGeoByPath, getPropertyBreadcrumb, mapAddressToGeo } from '../helpers/geo.js';

const crumb = (path) => getPropertyBreadcrumb(getGeoByPath(path), getGeoData());

describe('property breadcrumb (local geo)', () => {
	before(async () => {
		await initialGeoData();
	});

	test('city: Home, state, county, city', () => {
		const links = crumb('tx/austin').links;
		assert.deepEqual(
			links.map((l) => l.text),
			['Home', 'TX', 'Travis County', 'Austin'],
		);
		assert.equal(links[0].href, '/');
		assert.equal(links[1].href, '/property/tx');
		assert.equal(links[3].href, undefined);
	});

	test('zip: ends with the zip', () => {
		const links = crumb('tx/78744').links;
		assert.equal(links.at(-1).text, '78744');
		assert.equal(links.at(-1).href, undefined);
		assert.ok(links.some((l) => l.text === 'Austin'));
	});

	test('neighborhood: ends with the neighborhood name', () => {
		const links = crumb('tx/austin/southeast-austin_neighborhood').links;
		assert.equal(links.at(-2).text, 'Austin');
		assert.match(links.at(-1).text, /southeast/i);
		assert.equal(links.at(-1).href, undefined);
	});

	test('unknown geo: Home + state', () => {
		const links = crumb('tx/nowhere-land-xyz').links;
		assert.deepEqual(
			links.map((l) => l.text),
			['Home', 'TX'],
		);
	});

	test('listing: geo links plus address', () => {
		const geo = mapAddressToGeo({
			addressInfo: '101 Mel St',
			city: 'AUSTIN',
			county: 'TRAVIS COUNTY',
			state: 'TX',
			zipCode: '78744',
		});
		const links = getPropertyBreadcrumb(geo, getGeoData(), '101 Mel St, Austin, TX').links;
		assert.deepEqual(
			links.slice(0, 4).map((l) => l.text),
			['Home', 'TX', 'Travis County', 'Austin'],
		);
		assert.equal(links.at(-1).text, '101 Mel St, Austin, TX');
		assert.equal(links.at(-1).href, undefined);
		assert.equal(links.at(-2).text, '78744');
		assert.ok(links.at(-2).href);
	});
});
