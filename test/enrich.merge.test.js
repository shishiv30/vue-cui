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
import { searchPoisByName } from '../helpers/poiSearch.ts';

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
		assert.equal(searchPoisByName(rows, 'ABIA')[0].id, 'p1');
		assert.equal(searchPoisByName(rows, 'aus')[0].id, 'p1');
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
			cls: 'Q1248784',
			aka: ['ABIA', 'BSM'],
			lat: 30.195,
			lng: -97.67,
			code: 'AUS',
		},
		{
			qid: 'Q2',
			label: 'Robert Mueller Municipal Airport',
			cls: 'Q1248784',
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

	test('another kind of place, a part of it or a sibling does not match', async () => {
		const { sameName } = await import('../helpers/enrichOpen.ts');
		const at = { lat: 36, lng: -115 };
		const hospital = { id: 'h', name: 'Boulder City Hospital', category: 'hospital', ...at };
		const airport = { qid: 'Q9', label: 'Boulder City Airport', aka: [], cls: 'Q1248784', ...at };
		assert.deepEqual(matchOpen([hospital], [airport]), []);
		const stead = { id: 'r', name: 'Reno-Stead Airport', category: 'airport', ...at };
		const tahoe = {
			qid: 'Q7',
			label: 'Reno–Tahoe International Airport',
			aka: ['Reno Airport'],
			cls: 'Q1248784',
			...at,
		};
		assert.deepEqual(matchOpen([stead], [tahoe]), []);
		assert.ok(!sameName('Miller Hall at Bentley University', 'Bentley University'));
		assert.ok(!sameName('Canyon Middle School', 'Canyon High School'));
		assert.ok(!sameName('Covenant Medical Center', 'University Medical Center'));
		assert.ok(sameName('Rocori Senior High School', 'Rocori High School'));
		assert.ok(sameName('Carroll T Welch School', 'Carroll Welch School'));
	});

	test('a 3-letter name stays an alias outside airports', () => {
		const at = { lat: 32.98, lng: -96.75 };
		const row = {
			id: 'u',
			name: 'University of Texas at Dallas',
			category: 'college_university',
			...at,
		};
		const item = {
			qid: 'Q8',
			label: 'University of Texas at Dallas',
			aka: ['UTD'],
			cls: 'Q3918',
			...at,
		};
		assert.ok(matchOpen([row], [item])[0].aka.includes('UTD'));
	});
});
