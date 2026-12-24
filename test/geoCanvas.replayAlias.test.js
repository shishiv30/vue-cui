/** Replay reads the same rows as the live canvas, sidecar aliases (data/*-enrich) included. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLookups } from '../server/geoCanvas/replay.ts';
import { allSchoolRows, searchSchoolsByState } from '../server/utils/schoolRows.ts';
import { searchSchoolsByName } from '../helpers/schoolSearch.ts';

test('replay: a school is found by an alias its name does not match', async () => {
	// Picked from the data, so an enrichment run can change the rows.
	const byAlias = (r) => ({ name: r.aka.split('|')[0].split(' '), state: r.state });
	const row = allSchoolRows().find((r) => {
		if (!r.aka) return false;
		const rows = searchSchoolsByState(r.state);
		const noAka = rows.map((s) => ({ ...s, aka: '' }));
		return (
			searchSchoolsByName(rows, byAlias(r))[0]?.id === r.id &&
			searchSchoolsByName(noAka, byAlias(r))[0]?.id !== r.id
		);
	});
	assert.ok(row, 'no school with a useful alias in data/schools-enrich');
	const found = await loadLookups(null).searchSchoolByName(byAlias(row));
	assert.equal(found?.school.id, row.id);
});
