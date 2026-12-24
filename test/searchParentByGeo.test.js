import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { searchParentByGeo, toAddressGeo } from '../helpers/geo.js';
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
	assert.equal(searchParentByGeo(geo, 'zipcode', data).path, 'tx/78729');
	assert.equal(searchParentByGeo(geo, 'city', data).path, 'tx/austin');
	assert.equal(searchParentByGeo(geo, 'city', data).county, 'Travis County');
	assert.equal(searchParentByGeo(geo, 'county', data).county, 'Williamson County');
	assert.equal(searchParentByGeo(geo, 'state', data).path, 'tx');
	assert.equal(typeof searchParentByGeo(geo, 'zipcode', data).lat, 'number');
	assert.equal(searchParentByGeo(geo, 'neighborhood', data), null);
});

test('an address keeps its own city, not the zip main city', () => {
	const geo = toAddressGeo({ street: '1 Main St', city: 'Austin', state: 'TX', zip: '78660' });
	assert.equal(searchParentByGeo(geo, 'city', data).city, 'Austin');
	assert.equal(searchParentByGeo(geo, 'zipcode', data).city, 'Austin');
	assert.equal(
		searchParentByGeo(searchParentByGeo(geo, 'zipcode', data), 'city', data).path,
		'tx/austin',
	);
});

test('never down or sideways', () => {
	const city = searchParentByGeo(austin(), 'city', data);
	for (const kind of ['address', 'zipcode', 'neighborhood', 'city']) {
		assert.equal(searchParentByGeo(city, kind, data), null);
	}
	assert.equal(
		searchParentByGeo(searchParentByGeo(austin(), 'zipcode', data), 'neighborhood', data),
		null,
	);
});

test('neighborhood -> city', () => {
	const geo = {
		type: 'neighborhood',
		state: 'GA',
		city: 'Atlanta',
		neighborhood: 'Hunter Hills',
		path: 'ga/atlanta/hunter-hills_neighborhood',
	};
	assert.equal(searchParentByGeo(geo, 'city', data).path, 'ga/atlanta');
	assert.equal(searchParentByGeo(geo, 'county', data).county, 'Fulton County');
	assert.equal(searchParentByGeo(geo, 'zipcode', data), null);
	const address = { ...geo, type: 'address', address: '1 Main St' };
	assert.equal(searchParentByGeo(address, 'neighborhood', data).path, geo.path);
});

test('independent city: the zip county is the city, not the county of the same name', () => {
	const geo = toAddressGeo({ street: '1 Main St', city: 'Richmond', state: 'VA', zip: '23220' });
	assert.equal(searchParentByGeo(geo, 'county', data).county, 'Richmond City');
	assert.equal(searchParentByGeo(geo, 'county', data).path, 'va/richmond-city_county');
});

test('a `City` name lost in an address path is found again', () => {
	const geo = { type: 'address', state: 'UT', city: 'salt lake', address: '1 main st', path: '' };
	assert.equal(searchParentByGeo(geo, 'city', data).path, 'ut/salt-lake-city');
});

test('without data only own fields answer', () => {
	const geo = austin();
	assert.equal(searchParentByGeo(geo, 'city').path, 'tx/austin');
	assert.equal(searchParentByGeo(geo, 'county'), null);
});
