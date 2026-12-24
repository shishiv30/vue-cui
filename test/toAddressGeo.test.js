import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	getGeoByPath,
	getPathByGeo,
	mapAddressToGeo,
	toAddressGeo,
	toPageGeo,
} from '../helpers/geo.js';
import { poiAddressGeo } from '../helpers/poiSearch.js';
import { parseLink } from '../helpers/searchLink.js';

const roundTrip = (geo) => assert.equal(toPageGeo(getGeoByPath(geo.path)).path, geo.path);

test('POI row (data/poi/tx.csv) is an address geo', () => {
	const geo = poiAddressGeo(
		{
			name: 'Apple - Austin campus',
			address: '12545 Riata Vista Cir',
			city: 'Austin',
			zip: '78727',
			lat: '30.43053',
			lng: '-97.73524',
		},
		'TX',
	);
	assert.deepEqual(geo, {
		type: 'address',
		state: 'TX',
		city: 'Austin',
		zipcode: '78727',
		address: '12545 Riata Vista Cir',
		name: 'Apple - Austin campus',
		lat: 30.43053,
		lng: -97.73524,
		path: 'tx/austin/12545-riata-vista-cir_address',
	});
	roundTrip(geo);
});

test('workplace row (data/poi-curated/employers.csv) carries its own state', () => {
	const geo = poiAddressGeo({
		name: 'NVIDIA - Santa Clara HQ (Endeavor)',
		address: '2788 San Tomas Expressway',
		city: 'Santa Clara',
		zip: '95051',
		state: 'CA',
		lat: '37.37054',
		lng: '-121.96708',
	});
	assert.equal(geo.path, 'ca/santa-clara/2788-san-tomas-expressway_address');
});

test('school row (data/schools/va.csv) fits as it is; punctuation is cleaned', () => {
	const geo = toAddressGeo({
		name: 'The Basilica School Of St. Mary',
		street: '111 N. Church Street #2/B',
		city: 'Alexandria',
		state: 'VA',
		zip: '22314',
		lat: '38.795166',
		lng: '-77.046555',
	});
	assert.equal(geo.type, 'address');
	assert.equal(geo.path, 'va/alexandria/111-n-church-street-2-b_address');
	roundTrip(geo);
});

test('no street: the zip geo, else the city geo, nothing invented', () => {
	// `Near …` is another place's street.
	const row = {
		name: 'Mustang Stadium',
		address: 'Near 871 Taylor St',
		city: 'Hughes Springs',
		zip: '75656',
		lat: '33.00568',
		lng: '-94.63471',
	};
	assert.deepEqual(poiAddressGeo(row, 'TX'), {
		type: 'zipcode',
		state: 'TX',
		city: 'Hughes Springs',
		zipcode: '75656',
		lat: 33.00568,
		lng: -94.63471,
		path: 'tx/75656',
	});
	const noZip = poiAddressGeo({ ...row, zip: '', lat: '', lng: '' }, 'TX');
	assert.deepEqual(noZip, {
		type: 'city',
		state: 'TX',
		city: 'Hughes Springs',
		path: 'tx/hughes-springs',
	});
	assert.equal(toAddressGeo({ state: 'TX', street: '#', zip: '75656' }).type, 'zipcode');
	assert.equal(toAddressGeo({ state: 'TX' }), null);
	assert.equal(toAddressGeo({ city: 'Austin', street: '1 Main St' }), null);
});

test('listing row goes through mapAddressToGeo', () => {
	const geo = mapAddressToGeo({
		addressInfo: '101 Mel St',
		city: 'Winters',
		state: 'TX',
		county: 'Runnels County',
		zipCode: '79567',
	});
	assert.deepEqual(geo, {
		type: 'address',
		state: 'TX',
		county: 'Runnels County',
		city: 'Winters',
		zipcode: '79567',
		address: '101 Mel St',
		path: 'tx/winters/101-mel-st_address',
	});
	roundTrip(geo);
});

test('old address links with punctuation still read', () => {
	const path = 'tx/austin/101-n.-main-st_address';
	assert.equal(getGeoByPath(path).address, '101 n. main st');
	assert.equal(parseLink(`/property/${path}`).geo.path, path);
	assert.equal(getPathByGeo(getGeoByPath(path)), 'tx/austin/101-n-main-st_address');
});
