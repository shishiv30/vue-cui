import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normName, normStreet, normGrades, diffPair } from '../helpers/schoolDiff.ts';
import { metersBetween as meters } from '../helpers/geo.ts';
import { emptySchool } from '../helpers/schoolSync.ts';

const row = (o) => ({ ...emptySchool(), ...o });

test('normalizers', () => {
	assert.equal(normName('ST. JOHN ELEM SCH'), normName('Saint John Elementary School'));
	assert.equal(normStreet('600 East Alabama Avenue'), normStreet('600 E. Alabama Ave'));
	assert.equal(normGrades('PK, K-8'), 'PK-8');
	assert.equal(normGrades('K-12'), 'K-12');
});

test('meters', () => {
	const m = meters(row({ lat: '40', lng: '-100' }), row({ lat: '40.001', lng: '-100' }));
	assert.ok(m > 100 && m < 120);
	assert.ok(Number.isNaN(meters(row({}), row({ lat: '1', lng: '1' }))));
});

test('diffPair flags only real differences', () => {
	const a = row({ id: '1', nces_id: '1', name: 'Albertville Middle School', grades: '7-8', level: 'middle', mode: 'public', lat: '34.26', lng: '-86.2', zip: '35950' });
	const b = row({ id: '1', nces_id: '1', name: 'ALBERTVILLE MIDDLE SCH', grades: '7-8', level: 'middle', mode: 'public', lat: '34.26', lng: '-86.2', zip: '35950', source: 'nces-ccd' });
	assert.deepEqual(diffPair(a, b, 'open'), []);
	const far = diffPair(a, { ...b, lat: '34.27' }, 'closed').map((d) => d.type).sort();
	assert.deepEqual(far, ['closed_in_nces', 'coord_drift']);
});
