import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { geoAt, toAddressGeo } from '../helpers/geo.js';
import { getGeoData, initialGeoData } from '../data/index.js';

let data;
before(async () => {
	await initialGeoData();
	data = getGeoData();
});

// data/poi-curated: Austin city is mostly Travis County, zip 78729 is Williamson County.
const austin = () =>
	toAddressGeo({
		street: '7700 W Parmer Ln Bldg C',
		city: 'Austin',
		state: 'TX',
		zip: '78729',
		lat: '30.45781',
		lng: '-97.75337',
	});

test('address goes up to zip, city, county and state', () => {
	const geo = austin();
	assert.equal(geoAt(geo, 'zipcode', data).path, 'tx/78729');
	assert.equal(geoAt(geo, 'city', data).path, 'tx/austin');
	assert.equal(geoAt(geo, 'city', data).county, 'Travis County');
	assert.equal(geoAt(geo, 'county', data).county, 'Williamson County');
	assert.equal(geoAt(geo, 'state', data).path, 'tx');
	assert.equal(typeof geoAt(geo, 'zipcode', data).lat, 'number');
	assert.equal(geoAt(geo, 'neighborhood', data), null);
});

test('an address keeps its own city, not the zip main city', () => {
	const geo = toAddressGeo({ street: '1 Main St', city: 'Austin', state: 'TX', zip: '78660' });
	assert.equal(geoAt(geo, 'city', data).city, 'Austin');
	assert.equal(geoAt(geo, 'zipcode', data).city, 'Austin');
	assert.equal(geoAt(geoAt(geo, 'zipcode', data), 'city', data).path, 'tx/austin');
});

test('never down or sideways', () => {
	const city = geoAt(austin(), 'city', data);
	for (const kind of ['address', 'zipcode', 'neighborhood', 'city']) {
		assert.equal(geoAt(city, kind, data), null);
	}
	assert.equal(geoAt(geoAt(austin(), 'zipcode', data), 'neighborhood', data), null);
});

test('neighborhood -> city', () => {
	const geo = {
		type: 'neighborhood',
		state: 'GA',
		city: 'Atlanta',
		neighborhood: 'Hunter Hills',
		path: 'ga/atlanta/hunter-hills_neighborhood',
	};
	assert.equal(geoAt(geo, 'city', data).path, 'ga/atlanta');
	assert.equal(geoAt(geo, 'county', data).county, 'Fulton County');
	assert.equal(geoAt(geo, 'zipcode', data), null);
	const address = { ...geo, type: 'address', address: '1 Main St' };
	assert.equal(geoAt(address, 'neighborhood', data).path, geo.path);
});

test('independent city: the zip county is the city, not the county of the same name', () => {
	const geo = toAddressGeo({ street: '1 Main St', city: 'Richmond', state: 'VA', zip: '23220' });
	assert.equal(geoAt(geo, 'county', data).county, 'Richmond City');
	assert.equal(geoAt(geo, 'county', data).path, 'va/richmond-city_county');
});

test('a `City` name lost in an address path is found again', () => {
	const geo = { type: 'address', state: 'UT', city: 'salt lake', address: '1 main st', path: '' };
	assert.equal(geoAt(geo, 'city', data).path, 'ut/salt-lake-city');
});

test('without data only own fields answer', () => {
	const geo = austin();
	assert.equal(geoAt(geo, 'city').path, 'tx/austin');
	assert.equal(geoAt(geo, 'county'), null);
});
