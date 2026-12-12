import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	STATE_FIPS,
	formatSchoolId,
	mintSchoolId,
	seqOf,
	stateFips,
	toNcesId,
	toSchoolId,
} from '../helpers/schoolId.ts';

test('stateFips: case-insensitive, unknown is empty', () => {
	assert.equal(stateFips('tx'), '48');
	assert.equal(stateFips('MN'), '27');
	assert.equal(stateFips('PR'), '72');
	assert.equal(stateFips('XX'), '');
	assert.equal(new Set(Object.values(STATE_FIPS)).size, Object.keys(STATE_FIPS).length);
});

test('formatSchoolId: 7 digits, zero padded', () => {
	assert.equal(formatSchoolId('48', 7229), '4807229');
	assert.equal(formatSchoolId('01', 1), '0100001');
	assert.throws(() => formatSchoolId('48', 100000));
	assert.throws(() => formatSchoolId('4', 1));
});

test('toSchoolId / toNcesId round trip through the map', () => {
	const map = new Map([['483808012358', '4807229']]);
	assert.equal(toSchoolId('483808012358', map), '4807229');
	assert.equal(toNcesId('4807229', map), '483808012358');
	assert.equal(toSchoolId('999', map), '');
	assert.equal(toNcesId('0000000', map), '');
});

test('seqOf: only ids of that state', () => {
	assert.equal(seqOf('4807229', '48'), 7229);
	assert.equal(seqOf('0607229', '48'), 0);
	assert.equal(seqOf('soa-7', '48'), 0);
});

test('mintSchoolId: FIPS + max sequence + 1, never a used one', () => {
	assert.equal(mintSchoolId('06', [33929, 5, 100]), '0633930');
	assert.equal(mintSchoolId('72', []), '7200001');
	const used = new Set([1, 2, 3]);
	const minted = [];
	for (let i = 0; i < 3; i++) {
		const id = mintSchoolId('27', used);
		used.add(seqOf(id, '27'));
		minted.push(id);
	}
	assert.deepEqual(minted, ['2700004', '2700005', '2700006']);
	assert.throws(() => mintSchoolId('27', [99999]));
});

test('BIE school: the state of the row gives the FIPS, not NCES 59', () => {
	assert.equal(mintSchoolId(stateFips('MN'), [10]), '2700011');
});
