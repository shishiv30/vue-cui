import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { searchGeoImageByGeo, toGeoPhoto } from '../helpers/geoImage.js';
import { getGeoByPath } from '../helpers/geo.js';

const data = {
	city: [
		{ path: 'tx/austin', city: 'Austin', state: 'TX', county: 'Travis County' },
		{ path: 'tx/manor', city: 'Manor', state: 'TX', county: 'Travis County' },
		{ path: 'la/new-orleans', city: 'New Orleans', state: 'LA', county: 'Orleans Parish' },
		{ path: 'ca/lakeside', city: 'Lakeside', state: 'CA', county: 'San Diego County' },
		{ path: 'ca/lakeside-kern', city: 'Lakeside', state: 'CA', county: 'Kern County' },
	],
	county: [
		{ path: 'tx/travis_county', county: 'Travis County', countyCode: 'Travis', state: 'TX' },
		{ path: 'la/orleans_county', county: 'Orleans Parish', countyCode: 'Orleans', state: 'LA' },
		{ path: 'ca/kern_county', county: 'Kern County', countyCode: 'Kern', state: 'CA' },
	],
	zipcode: [
		{ path: 'tx/78701', zipcode: '78701', city: 'Austin', county: 'Travis', state: 'TX' },
		{ path: 'tx/78799', zipcode: '78799', city: 'Nowhere', county: 'Travis', state: 'TX' },
	],
};
const index = new Map(
	[
		'tx',
		'tx/austin',
		'tx/travis_county',
		'la',
		'la/orleans_county',
		'ca/lakeside',
		'ca/kern_county',
	].map((path) => [path, { path, file: `/geo/${path}.webp` }]),
);
const pick = (path, more) =>
	searchGeoImageByGeo({ ...getGeoByPath(path), ...more }, index, data)?.path ?? null;

describe('searchGeoImageByGeo', () => {
	test('state, county and city use their own photo', () => {
		assert.equal(pick('tx'), 'tx');
		assert.equal(pick('tx/travis_county'), 'tx/travis_county');
		assert.equal(pick('tx/austin'), 'tx/austin');
	});

	test('zip and neighborhood use the photo of their city', () => {
		assert.equal(pick('tx/78701'), 'tx/austin');
		assert.equal(pick('tx/austin/hyde-park_neighborhood'), 'tx/austin');
	});

	test('no city photo: county, then state, then null', () => {
		assert.equal(pick('tx/manor'), 'tx/travis_county');
		assert.equal(pick('tx/78799'), 'tx/travis_county');
		assert.equal(pick('la/new-orleans'), 'la/orleans_county');
		assert.equal(pick('tx/loving_county'), 'tx');
		assert.equal(pick('ny/albany'), null);
		assert.equal(searchGeoImageByGeo(null, index, data), null);
	});

	test('a renamed duplicate city never gets the bigger city photo', () => {
		assert.equal(pick('ca/lakeside'), 'ca/lakeside');
		assert.equal(pick('ca/lakeside', { cityPath: 'ca/lakeside-kern' }), 'ca/kern_county');
	});
});

test('toGeoPhoto: url on the image host and the full credit', () => {
	const row = {
		file: '/geo/tx.webp',
		author: 'Ann',
		license: 'CC BY 4.0',
		license_url: 'https://l',
		source_url: 'https://s',
	};
	assert.deepEqual(toGeoPhoto(row, 'https://cdn'), {
		src: 'https://cdn/images/geo/tx.webp',
		credit: { author: 'Ann', href: 'https://s', license: 'CC BY 4.0', licenseHref: 'https://l' },
	});
});
