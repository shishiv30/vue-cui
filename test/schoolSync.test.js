import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	fromCcd,
	fromSoa,
	mergeSchools,
	schoolsToCsv,
	unpackSchoolRows,
	SCHOOL_COLUMNS,
} from '../helpers/schoolSync.ts';
import { searchSchoolsByQuery } from '../helpers/schoolSearch.ts';

const ccd = {
	ncessch: '440000300121',
	school_name: 'Metro High',
	school_status: 1,
	school_level: 3,
	school_type: 1,
	charter: 0,
	magnet: 0,
	lowest_grade_offered: 9,
	highest_grade_offered: 12,
	leaid: '4400003',
	lea_name: 'Metro District',
	state_location: 'RI',
	zip_location: '02905-1234',
	latitude: 41.8,
	longitude: -71.4,
	enrollment: 791,
};
const soa = (o) => ({
	id: '1',
	name: 'X',
	type: 'public',
	state: 'RI',
	location: { lat: 41.9, lon: -71.5 },
	...o,
});

test('CCD maps level, grades, zip5; closed school dropped', () => {
	const r = fromCcd(ccd);
	assert.equal(r.level, 'high');
	assert.equal(r.grades, '9-12');
	assert.equal(r.zip, '02905');
	assert.equal(fromCcd({ ...ccd, school_status: 2 }), null);
});

test('merge: SOA adds rating by NCES id; private kept; previous rating kept without SOA', () => {
	const pub = fromSoa(soa({ id: '9', ncesId: '440000300121', rating: 8, reviewCount: 3 }));
	const priv = fromSoa(soa({ id: '7', type: 'private', rating: 0 }));
	const rows = mergeSchools([fromCcd(ccd)], [pub, priv]);
	assert.equal(rows.length, 2);
	const m = rows.find((r) => r.id === '440000300121');
	assert.equal(m.rating, '8');
	assert.equal(m.source, 'ccd+soa');
	assert.equal(m.name, 'X');
	assert.equal(rows.find((r) => r.id === 'soa-7').mode, 'private');
	const again = mergeSchools([fromCcd(ccd)], [], rows);
	assert.equal(again.length, 2);
	assert.equal(again.find((r) => r.id === '440000300121').rating, '8');
	// A SOA-only row is kept even when SOA returns data this run.
	const frozen = rows.map((r) => (r.id === 'soa-7' ? { ...r, source: 'soa-frozen' } : r));
	assert.ok(mergeSchools([fromCcd(ccd)], [pub], frozen).some((r) => r.id === 'soa-7'));
});

test('pack round trip and filter', () => {
	const rows = mergeSchools([fromCcd(ccd)], []);
	const packed = rows.map((r) => SCHOOL_COLUMNS.map((c) => r[c]));
	const back = unpackSchoolRows(packed);
	assert.deepEqual(back, rows);
	assert.ok(schoolsToCsv(rows).startsWith('"id","nces_id"'));
	assert.equal(
		searchSchoolsByQuery(back, { level: ['high'], bounds: [41, -72, 42, -71] }).length,
		1,
	);
	assert.equal(searchSchoolsByQuery(back, { minRating: 5 }).length, 0);
});

test('CSV formula guard: text cells guarded, numbers kept, round trip clean', async () => {
	const { CsvTable } = await import('../helpers/geoSync.ts');
	const { readSchoolCell } = await import('../helpers/schoolSync.ts');
	const row = {
		...mergeSchools([fromCcd(ccd)], [])[0],
		name: '=HYPERLINK("x")',
		street: '@home',
		lng: '-71.4',
	};
	const csv = schoolsToCsv([row]);
	assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
	assert.ok(csv.includes(`"'@home"`));
	assert.ok(csv.includes('"-71.4"'));
	const t = new CsvTable(csv);
	const back = Object.fromEntries(
		SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(t.rows[0], c))]),
	);
	assert.deepEqual(back, row);
});

test('mergeNces: ours stays, NCES fixes address and far coords, adds new rows', async () => {
	const { mergeNces, emptySchool: empty } = await import('../helpers/schoolSync.ts');
	const r = (o) => ({ ...empty(), ...o });
	const ours = [
		r({
			id: 'soa-1',
			soa_id: '1',
			name: 'St. Mary School',
			street: '1 Main St',
			city: 'Ames',
			zip: '50010',
			lat: '42',
			lng: '-93',
			grades: 'PK-8',
			level: 'combined',
			source: 'soa',
		}),
		r({
			id: '200',
			nces_id: '200',
			name: 'Same Elementary',
			street: '5 Oak Avenue',
			city: 'Ames',
			zip: '50010',
			lat: '42',
			lng: '-93',
			grades: 'K-5',
			level: 'elementary',
			source: 'ccd',
		}),
		r({ id: '300', nces_id: '300', name: 'Only Ours', source: 'soa' }),
	];
	const nces = [
		r({
			id: '900',
			nces_id: '900',
			name: 'ST MARY SCHOOL',
			street: '2 ELM ST',
			city: 'ANKENY',
			zip: '50010',
			lat: '42.5',
			lng: '-93',
			grades: 'K-8',
			level: 'elementary',
			mode: 'private',
			source: 'nces-pss',
			state: 'IA',
		}),
		r({
			id: '200',
			nces_id: '200',
			name: 'SAME ELEM SCH',
			street: '5 Oak Ave',
			city: 'Ames',
			zip: '50010',
			lat: '42.0001',
			lng: '-93',
			grades: 'K-6',
			source: 'nces-ccd',
			state: 'IA',
		}),
		r({
			id: '400',
			nces_id: '400',
			name: 'New School',
			lat: '41',
			lng: '-92',
			source: 'nces-ccd',
			state: 'IA',
		}),
		r({ id: '500', nces_id: '500', name: 'No Coords', source: 'nces-ccd', state: 'IA' }),
		r({
			id: '600',
			nces_id: '600',
			name: 'Guam School',
			lat: '13',
			lng: '144',
			source: 'nces-ccd',
			state: 'GU',
		}),
		r({
			id: '700',
			nces_id: '700',
			name: 'Closed One',
			lat: '41',
			lng: '-92',
			source: 'nces-ccd',
			state: 'IA',
		}),
	];
	const extras = new Map([
		['900', { status: 'open', locale: '21', teachers_fte: '5', student_teacher_ratio: '9' }],
		['200', { status: 'open', locale: '13', teachers_fte: '20', student_teacher_ratio: '14.5' }],
		['400', { status: 'open', locale: '41', teachers_fte: '', student_teacher_ratio: '' }],
		['700', { status: 'closed', locale: '', teachers_fte: '', student_teacher_ratio: '' }],
	]);
	const { rows, stats } = mergeNces(ours, nces, extras);
	const by = Object.fromEntries(rows.map((x) => [x.id, x]));
	// matched by name + zip: id stays, nces_id set, NCES address / coords win, grades / level stay ours
	assert.equal(by['soa-1'].nces_id, '900');
	assert.equal(by['soa-1'].name, 'St. Mary School');
	assert.equal(by['soa-1'].street, '2 Elm St');
	assert.equal(by['soa-1'].city, 'Ankeny');
	assert.equal(by['soa-1'].zip, '50010');
	assert.equal(by['soa-1'].lat, '42.5');
	assert.equal(by['soa-1'].grades, 'PK-8');
	assert.equal(by['soa-1'].level, 'combined');
	assert.equal(by['soa-1'].source, 'soa+nces');
	assert.equal(by['soa-1'].nces_status, 'open');
	assert.equal(by['soa-1'].locale, ''); // private: no public-only fields
	// same school, only abbreviations and a 10 m shift: nothing changes
	assert.equal(by['200'].name, 'Same Elementary');
	assert.equal(by['200'].lat, '42');
	assert.equal(by['200'].source, 'ccd');
	assert.equal(by['200'].locale, '13');
	assert.equal(by['200'].student_teacher_ratio, '14.5');
	// only ours is kept, only NCES is added when open, with coords, not a territory
	assert.equal(by['300'].source, 'soa');
	assert.equal(by['400'].source, 'nces');
	assert.ok(!by['500'] && !by['600'] && !by['700']);
	assert.equal(stats.added, 1);
	assert.equal(stats.skippedNoCoord, 1);
	assert.equal(stats.skippedTerritory, 1);
});
