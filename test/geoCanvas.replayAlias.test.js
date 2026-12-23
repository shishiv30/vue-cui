/** Replay reads the same rows as the live canvas, sidecar aliases (data/*-enrich) included. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLookups } from '../server/geoCanvas/replay.ts';
import { allSchoolRows, schoolsOfState } from '../server/utils/schoolRows.ts';
import { matchSchoolName } from '../helpers/schoolSearch.ts';

test('replay: a school is found by an alias its name does not match', async () => {
	// Picked from the data, so an enrichment run can change the rows.
	const byAlias = (r) => ({ name: r.aka.split('|')[0].split(' '), state: r.state });
	const row = allSchoolRows().find((r) => {
		if (!r.aka) return false;
		const rows = schoolsOfState(r.state);
		const noAka = rows.map((s) => ({ ...s, aka: '' }));
		return (
			matchSchoolName(rows, byAlias(r))[0]?.id === r.id &&
			matchSchoolName(noAka, byAlias(r))[0]?.id !== r.id
		);
	});
	assert.ok(row, 'no school with a useful alias in data/schools-enrich');
	const found = await loadLookups(null).findSchool(byAlias(row));
	assert.equal(found?.school.id, row.id);
});
