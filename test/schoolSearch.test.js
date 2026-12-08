import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	parseSchoolQuery,
	schoolNameWords,
	searchSchools,
	schoolHref,
} from '../helpers/schoolSearch.ts';
import { emptySchool } from '../helpers/schoolSync.ts';

const row = (o) => ({
	...emptySchool(),
	state: 'TX',
	city: 'Austin',
	lat: '30.3',
	lng: '-97.7',
	...o,
});
const rows = [
	row({
		id: '1',
		soa_id: '11',
		name: 'Laurel Mountain Elementary School',
		level: 'elementary',
		mode: 'public',
		rating: '10',
	}),
	row({
		id: '2',
		soa_id: '22',
		name: 'Austin High School',
		level: 'high',
		mode: 'public',
		rating: '7',
	}),
	row({ id: '3', name: 'St Mary Academy', level: 'combined', mode: 'private' }),
	row({
		id: '4',
		name: 'Round Rock High',
		level: 'high',
		mode: 'public',
		rating: '9',
		city: 'Round Rock',
		lat: '30.51',
		lng: '-97.68',
		zip: '78664',
	}),
];
const austin = { type: 'city', name: 'Austin', state: 'TX', lat: 30.3, lng: -97.7 };

test('parse: level, mode, rating; no school words → null', () => {
	assert.deepEqual(parseSchoolQuery('top rated high schools in Austin'), {
		level: ['high'],
		minRating: 8,
	});
	assert.deepEqual(parseSchoolQuery('high rated schools'), { minRating: 8 });
	assert.deepEqual(parseSchoolQuery('private school rated 6+'), {
		mode: ['private'],
		minRating: 6,
	});
	assert.deepEqual(parseSchoolQuery('high schools in Austin'), { level: ['high'] });
	assert.equal(parseSchoolQuery('3 bed homes in Austin under 600k'), null);
});

test('search: city scope, filters, rating order, name', () => {
	assert.deepEqual(
		searchSchools(rows, austin, {}).map((r) => r.id),
		['1', '2', '3'],
	);
	assert.deepEqual(
		searchSchools(rows, austin, { level: ['high'] }).map((r) => r.id),
		['2', '3'],
	);
	assert.deepEqual(
		searchSchools(rows, austin, { minRating: 8 }).map((r) => r.id),
		['1'],
	);
	const name = schoolNameWords('laurel mountain elementary austin', ['Austin']);
	assert.deepEqual(name, ['laurel', 'mountain']);
	assert.deepEqual(
		searchSchools(rows, austin, { name }).map((r) => r.id),
		['1'],
	);
	assert.deepEqual(
		searchSchools(
			rows,
			{ type: 'zipcode', name: '78664', state: 'TX', lat: 30.51, lng: -97.68 },
			{},
		).map((r) => r.id),
		['4'],
	);
});

test('href: by school id, else city', () => {
	assert.equal(schoolHref(rows[0]), '/property/tx/austin/11_school');
	assert.equal(schoolHref(rows[2]), '/property/tx/austin'); // no SOA id → city
	assert.equal(schoolHref({ ...rows[2], soa_id: '33' }), '/property/tx/austin/33_school'); // private: 5 mi by id
});
