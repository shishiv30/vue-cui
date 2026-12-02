import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CsvTable, countyKey, parseCsv, slug, syncState } from '../helpers/geoSync.js';

const CITIES = [
	'"city_ascii","state_id","id"',
	'"Austin","TX","1"',
	'"Royse City","TX","2"',
	'"Culver City","CA","3"',
	'"Belterra","TX","4"',
].join('\n');
const COUNTIES = ['"county_full","state_id"', '"DeWitt County","TX"', '"Nowhere County","TX"'].join(
	'\n',
);
const ZIPS = ['"zip","state_id"', '"78701","TX"', '"00501","TX"', '"99999","TX"'].join('\n');
const NBHDS = [
	'"neighborhood_ascii","city_name","city_id","state_id"',
	'"Brentwood - Highland","Austin","1","TX"',
	'"Dual","Austin","1","TX"',
	'"Missing Place","Austin","1","TX"',
	'"Lost","Belterra","4","TX"',
].join('\n');

function tables() {
	return {
		cities: new CsvTable(CITIES),
		counties: new CsvTable(COUNTIES),
		zips: new CsvTable(ZIPS),
		nbhds: new CsvTable(NBHDS),
	};
}

const fixtures = {
	'/state/TX/cities': [
		{ id: 10, countyId: 100, cityBaseUrl: 'austin-tx' },
		{ id: 20, countyId: 200, cityBaseUrl: 'royse-tx' },
		{ id: 30, countyId: 300, cityBaseUrl: 'culver-city-ca' },
	],
	'/state/TX/counties': [{ id: 500, name: 'De Witt County' }],
	'/state/TX/postalcodes': [
		{ code: '78701', cityId: 10, countyId: 100, cityType: 'preferred' },
		{ code: '78701', cityId: 11, countyId: 101, cityType: 'acceptable' },
		{ code: '00501', cityId: 12, countyId: 102, cityType: 'acceptable' },
	],
	'/city/10/neighborhoods': {
		R_NEIGHBORHOOD: [
			{ id: 903, cityId: 10, countyId: 100, nameForUrl: 'dual' },
			{ id: 904, cityId: 10, countyId: 100, nameForUrl: 'brentwood-highland' },
		],
		S_NEIGHBORHOOD: [{ id: 902, cityId: 10, countyId: 100, nameForUrl: 'dual' }],
		N_NEIGHBORHOOD: [{ id: 901, cityId: 10, countyId: 100, nameForUrl: 'dual' }],
		M_NEIGHBORHOOD: [],
	},
};

const getJson = async (p) => {
	if (!(p in fixtures)) throw new Error(`unexpected ${p}`);
	return fixtures[p];
};

describe('geo sync match rules', () => {
	test('slug and csv helpers', () => {
		assert.equal(slug('Brentwood - Highland'), 'brentwood-highland');
		assert.deepEqual(parseCsv('"a","b ""q"", c"\n"1","2"'), [
			['a', 'b "q", c'],
			['1', '2'],
		]);
	});

	test('countyKey: one trailing type word dropped, City kept', () => {
		const same = [
			['Anchorage Municipality', 'Anchorage County'],
			['Matanuska-Susitna Borough', 'Matanuska Susitna County'],
			['Juneau City and Borough', 'Juneau County'],
			['Bethel Census Area', 'Bethel County'],
			['St. Tammany Parish', 'Saint Tammany County'],
			['St. John the Baptist Parish', 'St John The Baptist County'],
			['District of Columbia', 'District Of Columbia County'],
			['Alexandria City', 'Alexandria City County'],
			['Charles City County', 'Charles City County'],
		];
		for (const [a, b] of same) assert.equal(countyKey(a), countyKey(b), a);
		assert.notEqual(countyKey('Charles City County'), countyKey('Alexandria City County'));
		assert.notEqual(countyKey('Capitol Planning Region'), countyKey('Hartford County'));
	});

	test('city: full slug first, then without trailing city; unmatched reported', async () => {
		const t = tables();
		const r = await syncState('TX', t, getJson);
		const ids = t.cities.rows.map((row) => [
			t.cities.get(row, 'geo_city_id'),
			t.cities.get(row, 'geo_county_id'),
		]);
		assert.deepEqual(ids, [
			['10', '100'],
			['20', '200'],
			['', ''],
			['', ''],
		]);
		assert.equal(r.city.local, 3);
		assert.equal(r.city.matched, 2);
		assert.deepEqual(r.unmatched.city, ['Belterra']);
	});

	test('county: spaces removed', async () => {
		const t = tables();
		const r = await syncState('TX', t, getJson);
		assert.equal(t.counties.get(t.counties.rows[0], 'geo_county_id'), '500');
		assert.deepEqual(r.unmatched.county, ['Nowhere County']);
	});

	test('zip: preferred row only', async () => {
		const t = tables();
		const r = await syncState('TX', t, getJson);
		const [a, b] = t.zips.rows;
		assert.equal(t.zips.get(a, 'geo_city_id'), '10');
		assert.equal(t.zips.get(b, 'geo_city_id'), '');
		assert.deepEqual(r.unmatched.zip, ['00501', '99999']);
	});

	test('nbhd: slug match, type priority M, N, S, R, unmatched reported', async () => {
		const t = tables();
		const r = await syncState('TX', t, getJson);
		const got = t.nbhds.rows.map((row) => t.nbhds.get(row, 'geo_nbhd_id'));
		assert.deepEqual(got, ['904', '901', '', '']);
		assert.equal(t.nbhds.get(t.nbhds.rows[0], 'geo_city_id'), '10');
		assert.deepEqual(r.unmatched.nbhd, ['Lost, Belterra', 'Missing Place, Austin']);
	});

	test('rerun with the same upstream data gives identical CSV', async () => {
		const t = tables();
		await syncState('TX', t, getJson);
		const first = Object.values(t).map((x) => x.toString());
		await syncState('TX', t, getJson);
		assert.deepEqual(
			Object.values(t).map((x) => x.toString()),
			first,
		);
		assert.equal(new CsvTable(first[0]).toString(), first[0]);
	});

	test('upstream failure throws and keeps earlier levels unchanged', async () => {
		const t = tables();
		const before = t.counties.toString();
		await assert.rejects(() =>
			syncState('TX', t, async (p) => {
				if (p.endsWith('/counties')) throw new Error('HTTP 500');
				return fixtures[p];
			}),
		);
		assert.equal(t.counties.toString(), before);
	});
});
