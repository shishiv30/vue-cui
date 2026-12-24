import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchAddressByStreet } from '../server/utils/addressMatch.ts';
import { streetKey } from '../helpers/geoCanvas/typedPlace.ts';

test('street spellings and suites are equal', () => {
	assert.equal(streetKey('7700 West Parmer Lane Bldg C'), streetKey('7700 W Parmer Ln.'));
});

test('a street needs its house number and a zip or city with state', () => {
	assert.equal(searchAddressByStreet({ street: 'Guadalupe St', zip: '78705' }), null);
	assert.equal(searchAddressByStreet({ street: '2026 Guadalupe St' }), null);
	assert.equal(searchAddressByStreet({ street: '2026 Guadalupe St', city: 'Austin' }), null);
	assert.equal(searchAddressByStreet({ street: '2026 Guadalupe St', zip: '78701' }), null);
	assert.equal(
		searchAddressByStreet({ street: '2026 Guadalupe St', zip: '78705' }).zipcode,
		'78705',
	);
});
