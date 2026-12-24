import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { formatFilter, parseFilter, queryByFields } from '../helpers/filterFormat.ts';

// A made-up content type: nothing here is a property.
const FIELDS = [
	{ key: 'year', kind: 'range' },
	{ key: 'size', kind: 'number' },
	{ key: 'sort', kind: 'one', values: ['age', 'name'] },
	{ key: 'element', kind: 'many', values: ['fire', 'water'] },
	{ key: 'wild', kind: 'flag' },
	{ key: 'den', kind: 'ids' },
];

const FILTER = {
	year: { min: 1900, max: 1950 },
	size: 0,
	sort: 'age',
	element: ['fire', 'water'],
	wild: true,
	den: ['aB1', 'c,2'],
};

describe('filter format', () => {
	test('writes each kind in field order, and reads it back', () => {
		const text = formatFilter(FIELDS, FILTER);
		assert.equal(
			decodeURIComponent(text),
			'year=1900_1950&size=0&sort=age&element[]=fire&element[]=water&wild=true&den[]=aB1&den[]=c,2',
		);
		assert.deepEqual(parseFilter(FIELDS, text), FILTER);
		assert.deepEqual(parseFilter(FIELDS, queryByFields(FIELDS, FILTER)), FILTER);
	});

	test('reads plain keys, open ranges, and trims words but keeps id case', () => {
		assert.deepEqual(
			parseFilter(FIELDS, { year: '_1950', sort: ' AGE ', element: 'Fire', den: ' aB1 ' }),
			{ year: { max: 1950 }, sort: 'age', element: ['fire'], den: ['aB1'] },
		);
	});

	test('drops unknown keys and bad values', () => {
		assert.deepEqual(
			parseFilter(FIELDS, {
				year: '1900',
				size: 'big',
				sort: ['constructor', 'age'],
				'element[]': ['ice'],
				wild: 'yes',
				'den[]': '',
				color: 'red',
			}),
			{},
		);
		assert.equal(formatFilter(FIELDS, { year: {}, element: [], wild: false, size: '' }), '');
	});
});
