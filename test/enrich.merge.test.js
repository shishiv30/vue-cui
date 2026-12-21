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

describe('open-data match', async () => {
	const { matchOpen, nameScore } = await import('../helpers/enrichOpen.ts');
	const rows = [
		{
			id: 'a',
			name: 'American Airlines Austin-Bergstorm International Airport',
			lat: 30.193,
			lng: -97.671,
		},
		{ id: 'm', name: 'Robert Mueller Municipal Airport', lat: 30.298, lng: -97.698 },
	];
	const items = [
		{
			qid: 'Q1',
			label: 'Austin-Bergstrom International Airport',
			aka: ['ABIA', 'BSM'],
			lat: 30.195,
			lng: -97.67,
			code: 'AUS',
		},
		{
			qid: 'Q2',
			label: 'Robert Mueller Municipal Airport',
			aka: ['AUS', 'KAUS'],
			lat: 30.298,
			lng: -97.698,
		},
		{ qid: 'Q3', label: 'Austin-Bergstrom International Airport', aka: [], lat: 31.5, lng: -97.67 },
	];
	test('matches by place and name; a code only as the current IATA code', () => {
		const out = Object.fromEntries(matchOpen(rows, items).map((r) => [r.id, r]));
		assert.deepEqual(out.a.aka, ['Austin-Bergstrom International Airport', 'ABIA', 'AUS']);
		assert.equal(out.a.attrs.wikidata, 'Q1');
		assert.deepEqual(out.m.aka, ['Robert Mueller Municipal Airport']);
		assert.ok(nameScore('Klein High School', 'Klein Oak High School') < 1);
	});
});
