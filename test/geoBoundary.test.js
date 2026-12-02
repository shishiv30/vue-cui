import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getBoundaryKey } from '../helpers/geo.js';

describe('getBoundaryKey', () => {
	test('state', () => {
		assert.equal(getBoundaryKey({ type: 'state', state: 'CA' }), 'state-ca');
	});
	test('county, with and without suffix', () => {
		assert.equal(
			getBoundaryKey({ type: 'county', state: 'CA', county: 'santa clara' }),
			'county-santa-clara-county-ca',
		);
		assert.equal(
			getBoundaryKey({ type: 'county', state: 'CA', county: 'Santa Clara County' }),
			'county-santa-clara-county-ca',
		);
	});
	test('city', () => {
		assert.equal(
			getBoundaryKey({ type: 'city', state: 'CA', city: 'San Jose', county: 'Santa Clara County' }),
			'city-san-jose-santa-clara-county-ca',
		);
	});
	test('neighborhood', () => {
		assert.equal(
			getBoundaryKey({
				type: 'neighborhood',
				state: 'CA',
				neighborhood: 'North Central San Mateo',
				city: 'San Mateo',
				county: 'San Mateo County',
			}),
			'neighborhood-north-central-san-mateo-san-mateo-san-mateo-county-ca',
		);
	});
	test('zipcode', () => {
		assert.equal(
			getBoundaryKey({ type: 'zipcode', state: 'CA', zipcode: '95121' }),
			'zipcode-95121',
		);
	});
	test('missing data → null', () => {
		assert.equal(getBoundaryKey({ type: 'city', state: 'CA', city: 'San Jose' }), null);
		assert.equal(getBoundaryKey({ type: 'county', state: 'CA' }), null);
		assert.equal(getBoundaryKey({ type: 'zipcode', state: 'CA' }), null);
		assert.equal(getBoundaryKey({ type: 'address', state: 'CA' }), null);
		assert.equal(getBoundaryKey(null), null);
	});
});
