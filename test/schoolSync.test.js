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
import { filterSchools } from '../helpers/schoolSearch.ts';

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
});

test('pack round trip and filter', () => {
	const rows = mergeSchools([fromCcd(ccd)], []);
	const packed = rows.map((r) => SCHOOL_COLUMNS.map((c) => r[c]));
	const back = unpackSchoolRows(packed);
	assert.deepEqual(back, rows);
	assert.ok(schoolsToCsv(rows).startsWith('"id","nces_id"'));
	assert.equal(filterSchools(back, { level: ['high'], bounds: [41, -72, 42, -71] }).length, 1);
	assert.equal(filterSchools(back, { minRating: 5 }).length, 0);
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
