import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { CsvTable } from '../helpers/geoSync.ts';
import { SCHOOL_COLUMNS, readSchoolCell } from '../helpers/schoolSync.ts';
import {
	parseSchoolQuery,
	searchSchoolsByArea,
	schoolHref,
	searchesBySchoolId,
	gradeRange,
} from '../helpers/schoolSearch.ts';
import cases from './fixtures/schoolSearchCases.js';

// Needs data/schools/*.csv (npm run sync:schools); skipped when not synced.
const SCHOOL_DIR = 'data/schools';
const synced = fs.existsSync(SCHOOL_DIR);
const schoolsByState = new Map();
function schoolsOf(state) {
	if (!schoolsByState.has(state)) {
		const t = new CsvTable(fs.readFileSync(`${SCHOOL_DIR}/${state.toLowerCase()}.csv`, 'utf8'));
		schoolsByState.set(
			state,
			t.rows.map((r) =>
				Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(r, c))])),
			),
		);
	}
	return schoolsByState.get(state);
}

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

const sorted = (q) =>
	Object.fromEntries(
		Object.entries(q || {}).map(([k, v]) => [k, Array.isArray(v) ? [...v].sort() : v]),
	);

for (const row of cases) {
	test(`school case: ${row.q}`, { skip: !synced && 'data/schools not synced' }, () => {
		const places = extractQuery(row.q, null, index)
			.chips.filter((c) => !c.supersededBy && c.kind === 'place')
			.map((c) => c.geo);
		assert.deepEqual(places.map((g) => g.path).sort(), row.places, 'places');
		const q = parseSchoolQuery(row.q);
		assert.deepEqual(sorted(q), sorted(row.school), 'school query');
		for (const geo of places) {
			const recs = searchSchoolsByArea(schoolsOf(geo.state), geo, q);
			assert.ok(recs.length, `no school recommended in ${geo.path}`);
			assert.ok(recs.every(schoolHref), `a school in ${geo.path} has no link`);
			const publicOnly = !q.mode || q.mode.includes('public');
			if (publicOnly)
				assert.ok(recs.some(searchesBySchoolId), `no school-id search in ${geo.path}`);
			const top = recs[0];
			if (q.level) {
				const ok =
					q.level.includes(top.level) ||
					top.level === 'combined' ||
					(q.level.includes('preschool') && /^p/i.test(top.grades));
				assert.ok(ok, `top level ${top.level} ${top.grades}`);
			}
			if (q.mode) assert.ok(q.mode.includes(recs[0].mode), `top mode ${recs[0].mode}`);
			if (row.nearest) {
				// 5 schools teaching every wished grade, nearest to the geo center first
				assert.equal(recs.length, 5);
				for (const r of recs) {
					const [lo, hi] = gradeRange(r.grades);
					assert.ok(
						q.grades.every((g) => g >= lo && g <= hi),
						`${r.name} ${r.grades}`,
					);
				}
				const d = recs.map((r) => (r.lat - geo.lat) ** 2 + (r.lng - geo.lng) ** 2);
				assert.deepEqual(
					d,
					[...d].sort((a, b) => a - b),
					'nearest first',
				);
			}
		}
	});
}
