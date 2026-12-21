import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
	akaById,
	cleanAka,
	cleanAttrs,
	enrichToCsv,
	mergeEnrich,
	parseEnrich,
} from '../helpers/enrichSchema.ts';
import { findAnchors } from '../helpers/poiSearch.ts';

const names = new Map([
	['p1', 'Austin-Bergstrom International Airport'],
	['p2', 'Dell Technologies HQ'],
]);
const src = ['https://www.wikidata.org/wiki/Q1'];

describe('enrich merge', () => {
	test('drops name copies, dupes and bad attrs', () => {
		assert.deepEqual(
			cleanAka('Dell Technologies HQ', [
				'dell technologies hq',
				'Dell',
				'Dell Tech',
				'DELL TECH',
				'a',
			]),
			['Dell Tech'],
		);
		assert.deepEqual(
			cleanAttrs({ website: 'javascript:x', founded: '1984', bogus: 1, programs: ['AP', 'AP'] }),
			{
				founded: 1984,
				programs: ['AP'],
			},
		);
	});

	test('skips unknown ids and rows without a source', () => {
		const out = mergeEnrich(
			[],
			[
				{ id: 'p1', aka: ['AUS', 'ABIA'], sources: src },
				{ id: 'zz', aka: ['x'], sources: src },
				{ id: 'p2', aka: ['Dell'], sources: [] },
			],
			names,
			'2026-12-19',
		);
		assert.equal(out.added, 1);
		assert.deepEqual(out.skipped, ['zz', 'p2']);
		assert.equal(out.rows[0].aka, 'AUS|ABIA');
	});

	test('adds to an existing row, keeps reviewed, round-trips CSV', () => {
		const first = mergeEnrich(
			[],
			[{ id: 'p1', aka: ['AUS'], sources: src, status: 'reviewed' }],
			names,
			'd1',
		);
		const next = mergeEnrich(
			first.rows,
			[{ id: 'p1', aka: ['ABIA'], attrs: { wikidata: 'Q1' }, sources: src }],
			names,
			'd2',
		);
		const row = parseEnrich(enrichToCsv(next.rows))[0];
		assert.equal(row.aka, 'AUS|ABIA');
		assert.equal(row.status, 'reviewed');
		assert.equal(JSON.parse(row.attrs).wikidata, 'Q1');
		assert.equal(akaById(next.rows).get('p1'), 'AUS|ABIA');
	});
});

describe('anchor alias match', () => {
	const rows = [
		{
			id: 'p1',
			name: 'Austin-Bergstrom International Airport',
			category: 'airport',
			lat: '30.19',
			lng: '-97.67',
			city: 'Austin',
			zip: '',
			aka: 'AUS|ABIA',
		},
		{
			id: 'p3',
			name: 'Abia Clinic',
			category: 'hospital',
			lat: '30.2',
			lng: '-97.7',
			city: 'Austin',
			zip: '',
		},
	];
	test('an exact alias finds the row first', () => {
		assert.equal(findAnchors(rows, 'ABIA')[0].id, 'p1');
		assert.equal(findAnchors(rows, 'aus')[0].id, 'p1');
	});
});
