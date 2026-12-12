import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	ccdGrade,
	pssGrade,
	fromNcesCcd,
	fromNcesPss,
	parseEdgePublicLine,
	parseEdgePrivate,
	extraToCsv,
	NCES_EXTRA_COLUMNS,
} from '../helpers/ncesMap.ts';
import { parseDbf } from '../helpers/dbf.ts';

const CCD = {
	NCESSCH: '010000500870',
	SCH_NAME: 'Albertville Middle School',
	LEAID: '0100005',
	LEA_NAME: 'Albertville City',
	LSTREET1: '600 E Alabama Ave',
	LCITY: 'Albertville',
	LSTATE: 'AL',
	LZIP: '35950',
	PHONE: '(256)878-2341',
	WEBSITE: 'http://www.albertk12.org',
	SY_STATUS_TEXT: 'Open',
	SCH_TYPE_TEXT: 'Regular School',
	CHARTER_TEXT: 'No',
	GSLO: '07',
	GSHI: '08',
	LEVEL: 'Middle',
	NSLP_STATUS_TEXT: 'Yes under Community Eligibility Option (CEO)',
	VIRTUAL_TEXT: 'No virtual instruction',
};
const LINE =
	'010000500870|0100005|Albertville Middle School|01|600 E Alabama Ave|Albertville|AL|35950|01|01095|Marshall County|32|34.260200|-86.206200|10700';

test('grade codes', () => {
	assert.equal(ccdGrade('PK'), 'PK');
	assert.equal(ccdGrade('KG'), 'K');
	assert.equal(ccdGrade('07'), '7');
	assert.equal(ccdGrade('M'), '');
	assert.equal(pssGrade('2'), 'PK');
	assert.equal(pssGrade('3'), 'K');
	assert.equal(pssGrade('6'), '1');
	assert.equal(pssGrade('17'), '12');
	assert.equal(pssGrade('1'), 'UG');
	assert.equal(pssGrade(''), '');
});

test('EDGE public line', () => {
	const e = parseEdgePublicLine(LINE);
	assert.equal(e.id, '010000500870');
	assert.deepEqual(e.geo, {
		lat: '34.2602',
		lng: '-86.2062',
		locale: '32',
		county_fips: '01095',
		county_name: 'Marshall County',
	});
	assert.equal(parseEdgePublicLine('bad'), null);
});

test('CCD row to school and extra', () => {
	const geo = parseEdgePublicLine(LINE).geo;
	const { school, extra } = fromNcesCcd(CCD, geo, {
		enrollment: 523,
		teachers: 45.17,
		free: 100,
		reduced: 20,
	});
	assert.equal(school.id, '010000500870');
	assert.equal(school.nces_id, '010000500870');
	assert.equal(school.level, 'middle');
	assert.equal(school.grades, '7-8');
	assert.equal(school.mode, 'public');
	assert.equal(school.type, 'regular');
	assert.equal(school.district_id, '0100005');
	assert.equal(school.zip, '35950');
	assert.equal(school.lat, '34.2602');
	assert.equal(school.county_fips, '01095');
	assert.equal(school.enrollment, '523');
	assert.equal(school.source, 'nces-ccd');
	assert.equal(extra.status, 'open');
	assert.equal(extra.phone, '(256)878-2341');
	assert.equal(extra.student_teacher_ratio, '11.6');
	assert.equal(extra.free_lunch, '100');
});

test('CCD closed school is kept and marked, charter flag', () => {
	const { school, extra } = fromNcesCcd({
		...CCD,
		SY_STATUS_TEXT: 'Closed',
		CHARTER_TEXT: 'Yes',
		LEVEL: 'Other',
		GSLO: 'M',
		GSHI: 'M',
	});
	assert.equal(extra.status, 'closed');
	assert.equal(school.mode, 'charter');
	assert.equal(school.level, 'combined');
	assert.equal(school.grades, '');
	assert.equal(school.lat, '');
});

test('PSS row with EDGE coords', () => {
	const r = {
		PPIN: 'A2380006',
		PINST: 'MT. PILGRIM CHRISTIAN ACADEMY',
		PADDRS: '6746 GRASSELLI RD',
		PCITY: 'FAIRFIELD',
		PSTABB: 'AL',
		PZIP: '35064',
		PPHONE: '2057805096',
		PCNTY24: '01073',
		LATITUDE24: '33.46998',
		LONGITUDE24: '-86.924519',
		ULOCALE24: '21',
		LEVEL: '1',
		LOGR2024: '3',
		HIGR2024: '11',
		NUMSTUDS: '49',
		NUMTEACH: '6.5',
		STTCH_RT: '-1',
	};
	const own = fromNcesPss(r);
	assert.equal(own.school.lat, '33.46998');
	assert.equal(own.school.grades, 'K-6');
	assert.equal(own.school.mode, 'private');
	assert.equal(own.school.level, 'elementary');
	assert.equal(own.school.source, 'nces-pss');
	assert.equal(own.extra.student_teacher_ratio, '');
	const edge = parseEdgePrivate({ PPIN: 'A2380006', LAT: '3.3e+01', LON: '-8.7e+01', STFIP: '01', CNTY: '073' });
	const withEdge = fromNcesPss(r, edge.geo);
	assert.equal(withEdge.school.lat, '33');
	assert.equal(withEdge.school.county_fips, '01073');
});

test('extra csv has the header and one row', () => {
	const { extra } = fromNcesCcd(CCD);
	const lines = extraToCsv([extra]).trim().split('\n');
	assert.equal(lines.length, 2);
	assert.equal(lines[0].split(',').length, NCES_EXTRA_COLUMNS.length);
});

test('dbf reader', () => {
	// one field NAME (C, 4), two records, one deleted
	const headerLen = 32 + 32 + 1;
	const recLen = 5;
	const buf = new Uint8Array(headerLen + recLen * 2);
	const v = new DataView(buf.buffer);
	v.setUint32(4, 2, true);
	v.setUint16(8, headerLen, true);
	v.setUint16(10, recLen, true);
	buf.set([...'NAME'].map((c) => c.charCodeAt(0)), 32);
	buf[32 + 11] = 'C'.charCodeAt(0);
	buf[32 + 16] = 4;
	buf[64] = 0x0d;
	buf.set([0x20, ...[...'ab  '].map((c) => c.charCodeAt(0))], headerLen);
	buf.set([0x2a, ...[...'zz  '].map((c) => c.charCodeAt(0))], headerLen + recLen);
	assert.deepEqual(parseDbf(buf), [{ NAME: 'ab' }]);
});
