import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import {
	CITY_SUFFIX_NAMES,
	searchCityNameByPath,
	getCityPath,
	getPathByGeo,
	getSchoolPath,
	geoSlug,
	toAddressGeo,
} from '../helpers/geo.js';
import { getGeoData, initialGeoData } from '../data/index.js';

let data;
before(async () => {
	await initialGeoData();
	data = getGeoData();
});

test('` City` is part of the name in every path', () => {
	assert.equal(getSchoolPath('11', 'Oklahoma City', 'OK'), 'ok/oklahoma-city/11_school');
	const geo = toAddressGeo({ street: '1 Main St', city: 'Salt Lake City', state: 'UT' });
	assert.equal(geo.path, 'ut/salt-lake-city/1-main-st_address');
	assert.equal(
		getPathByGeo({
			type: 'neighborhood',
			neighborhood: 'Downtown',
			city: 'Kansas City',
			state: 'MO',
		}),
		'mo/kansas-city/downtown_neighborhood',
	);
});

test('the suffix list holds only names the city list does not know', () => {
	const cities = new Set(data.city.map((c) => `${c.state.toLowerCase()}/${geoSlug(c.city)}`));
	for (const path of CITY_SUFFIX_NAMES) {
		assert.ok(!cities.has(path), path);
		assert.ok(cities.has(path.replace(/-city$/, '')), path);
	}
	assert.equal(getCityPath('New York City', 'NY'), 'ny/new-york');
	// Lincoln City, IN is not Lincoln: not on the list.
	assert.equal(getCityPath('Lincoln City', 'IN'), 'in/lincoln-city');
});

test('an old short path reads as the right city, a real short name stays', () => {
	assert.equal(searchCityNameByPath('oklahoma', 'OK', data), 'Oklahoma City');
	assert.equal(searchCityNameByPath('salt lake', 'UT', data), 'Salt Lake City');
	assert.equal(searchCityNameByPath('union', 'NJ', data), 'union');
	assert.equal(searchCityNameByPath('austin', 'TX', data), 'austin');
	assert.equal(searchCityNameByPath('nowhere', 'TX', data), 'nowhere');
});
