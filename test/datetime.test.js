import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
	stringToDate,
	dateToString,
	timeToString,
	timeDiff,
	durationText,
	getClockByText,
	getUtcTimeByClockText,
	DATE_FORMAT,
} from '../helpers/datetime.js';

describe('datetime', () => {
	test('stringToDate parses ISO and US date strings', () => {
		const iso = stringToDate('2024-06-15T14:30:00.000Z');
		assert.ok(iso instanceof Date);
		assert.equal(dateToString(iso, 'MM/DD/YYYY'), '06/15/2024');

		const us = stringToDate('03/04/2025');
		assert.equal(dateToString(us, 'MM/DD/YYYY'), '03/04/2025');

		const usTrimmed = stringToDate('  01/02/2024  ');
		assert.equal(dateToString(usTrimmed, 'MM/DD/YYYY'), '01/02/2024');

		assert.equal(stringToDate('not-a-date'), null);
	});

	test('stringToDate converts ISO and US date-only strings', () => {
		const isoDateOnly = stringToDate('2027-05-01');
		assert.ok(isoDateOnly instanceof Date);
		assert.equal(isoDateOnly.toISOString(), '2027-05-01T00:00:00.000Z');

		const usDateOnly = stringToDate('05/31/2023');
		assert.ok(usDateOnly instanceof Date);
		assert.equal(dateToString(usDateOnly, 'MM/DD/YYYY'), '05/31/2023');

		const usDashed = stringToDate('08-23-2023');
		assert.ok(usDashed instanceof Date);
		assert.equal(dateToString(usDashed, 'MM/DD/YYYY'), '08/23/2023');
	});

	test('stringToDate converts time-only string to today', () => {
		const today = new Date();
		const parsed = stringToDate('09:35:00');
		assert.ok(parsed instanceof Date);
		assert.equal(parsed.getUTCFullYear(), today.getUTCFullYear());
		assert.equal(parsed.getUTCMonth(), today.getUTCMonth());
		assert.equal(parsed.getUTCDate(), today.getUTCDate());
		assert.equal(timeToString(parsed, 'HH:MM:SS'), '09:35:00');
	});

	test('zoneless date-times are UTC in every time zone', () => {
		const original = process.env.TZ;
		const durations = new Set();
		try {
			for (const zone of ['UTC', 'America/Chicago', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
				process.env.TZ = zone;
				const parsed = stringToDate('2026-12-14 00:00:00');
				assert.equal(parsed.toISOString(), '2026-12-14T00:00:00.000Z', zone);
				assert.equal(dateToString(parsed, 'MM/DD/YYYY'), '12/14/2026', zone);
				durations.add(durationText('2026-01-01 02:00:00', '2026-03-01 02:00:00'));
			}
		} finally {
			if (original === undefined) {
				delete process.env.TZ;
			} else {
				process.env.TZ = original;
			}
		}
		assert.deepEqual([...durations], ['2 months']);
	});

	test('stringToDate returns null for empty or unparseable', () => {
		assert.equal(stringToDate(null), null);
		assert.equal(stringToDate(''), null);
		assert.equal(stringToDate('2024-13-40'), null);
		assert.equal(stringToDate('not-a-date'), null);
	});

	test('dateToString and timeToString format tokens', () => {
		const date = new Date(Date.UTC(2024, 5, 15, 9, 5, 7));
		assert.equal(dateToString(date, 'MM/DD/YYYY'), '06/15/2024');
		assert.equal(dateToString(date, 'YYYY-MM-DD'), '2024-06-15');
		assert.equal(timeToString(date, 'HH:MM:SS'), '09:05:07');
	});

	test('dateToString and timeToString accept number and ISO string', () => {
		const utc = Date.UTC(2024, 7, 10, 12, 0, 5);
		assert.equal(dateToString(utc, 'MM/DD/YYYY'), '08/10/2024');
		assert.equal(timeToString(utc, 'HH:MM:SS'), '12:00:05');
		assert.equal(dateToString('2024-08-10T12:00:05', 'YYYY-MM-DD'), '2024-08-10');
	});

	test('dateToString and timeToString return empty for invalid input', () => {
		assert.equal(dateToString(new Date(Number.NaN), 'MM/DD/YYYY'), '');
		assert.equal(dateToString('not-a-date', 'MM/DD/YYYY'), '');
		assert.equal(timeToString(Number.NaN, 'HH:MM:SS'), '');
	});

	test('dateToString returns empty for unsupported types', () => {
		assert.equal(dateToString(undefined, 'MM/DD/YYYY'), '');
		assert.equal(timeToString(undefined, 'HH:MM:SS'), '');
	});

	test('timeDiff uses now when compareDate is null', () => {
		const now = Date.now();
		const twoMinAgo = new Date(now - 2 * 60 * 1000);
		assert.equal(timeDiff(twoMinAgo), 'Just Now');

		const twentyMinAgo = new Date(now - 20 * 60 * 1000);
		assert.equal(timeDiff(twentyMinAgo), '20 min ago');

		const threeMinSoon = new Date(now + 3 * 60 * 1000);
		assert.equal(timeDiff(threeMinSoon), 'Just Now');
	});

	test('timeDiff thresholds', () => {
		const base = new Date('2024-01-15T12:00:00.000Z');

		assert.equal(timeDiff(new Date(base.getTime() - 2 * 60 * 1000), base), 'Just Now');
		assert.equal(timeDiff(new Date(base.getTime() - 5 * 60 * 1000), base), '5 min ago');
		assert.equal(timeDiff(new Date(base.getTime() - 20 * 60 * 1000), base), '20 min ago');
		assert.equal(timeDiff(new Date(base.getTime() + 5 * 60 * 60 * 1000), base), '5 hr soon');
		assert.equal(
			timeDiff(new Date(base.getTime() + 47 * 60 * 60 * 1000 + 59 * 60 * 1000), base),
			'47 hr soon',
		);
		assert.equal(
			timeDiff(new Date(base.getTime() - 10 * 24 * 60 * 60 * 1000), base),
			'10 days ago',
		);
		assert.equal(
			timeDiff(new Date(base.getTime() - 29 * 24 * 60 * 60 * 1000), base),
			'29 days ago',
		);
		assert.equal(
			timeDiff(new Date(base.getTime() - 45 * 24 * 60 * 60 * 1000), base),
			'1 monthes ago',
		);
		assert.equal(
			timeDiff(new Date(base.getTime() - 400 * 24 * 60 * 60 * 1000), base),
			'1 years ago',
		);
	});

	test('timeDiff monthes soon and invalid compareDate', () => {
		const base = new Date('2024-06-01T12:00:00.000Z');
		assert.equal(timeDiff(new Date('2024-08-01T12:00:00.000Z'), base), '2 monthes soon');
		assert.equal(timeDiff(base, 'not valid'), '');
	});

	test('timeDiff accepts ISO strings for both arguments', () => {
		assert.equal(timeDiff('2024-01-20T12:00:00.000Z', '2024-01-15T12:00:00.000Z'), '5 days soon');
	});

	test('timeDiff empty when primary date is invalid', () => {
		assert.equal(timeDiff('invalid-date', new Date()), '');
	});
});

describe('datetime in a time zone', () => {
	const iso = (value, zone) => stringToDate(value, zone)?.toISOString();

	test('a value without a zone is wall time in the zone', () => {
		const chicago = 'America/Chicago';
		assert.equal(iso('2026-01-15', chicago), '2026-01-15T06:00:00.000Z');
		assert.equal(iso('2026-07-15', chicago), '2026-07-15T05:00:00.000Z');
		assert.equal(iso('07/15/2026', chicago), '2026-07-15T05:00:00.000Z');
		assert.equal(iso('2026-07-15 13:30:05.5', chicago), '2026-07-15T18:30:05.500Z');
		assert.equal(iso('2026-07-15', 'America/New_York'), '2026-07-15T04:00:00.000Z');
		assert.equal(iso('2026-07-15', 'Pacific/Honolulu'), '2026-07-15T10:00:00.000Z');
	});

	test('both sides of a DST change get their own offset', () => {
		const chicago = 'America/Chicago';
		assert.equal(iso('2026-03-08 00:00:00', chicago), '2026-03-08T06:00:00.000Z');
		assert.equal(iso('2026-03-08 03:00:00', chicago), '2026-03-08T08:00:00.000Z');
		assert.equal(iso('2026-03-09 00:00:00', chicago), '2026-03-09T05:00:00.000Z');
		assert.equal(iso('2026-11-01 00:00:00', chicago), '2026-11-01T05:00:00.000Z');
		assert.equal(iso('2026-11-02 00:00:00', chicago), '2026-11-02T06:00:00.000Z');
	});

	test('a value with Z or an offset keeps it', () => {
		assert.equal(iso('2026-07-15T12:00:00Z', 'America/Chicago'), '2026-07-15T12:00:00.000Z');
		assert.equal(iso('2026-07-15T12:00:00+02:00', 'Asia/Tokyo'), '2026-07-15T10:00:00.000Z');
	});

	test('formatting uses the zone', () => {
		const instant = '2026-07-15T03:00:00.000Z';
		assert.equal(dateToString(instant, DATE_FORMAT, 'America/Chicago'), '07/14/2026');
		assert.equal(timeToString(instant, 'HH:MM', 'America/Chicago'), '22:00');
		assert.equal(dateToString(instant, DATE_FORMAT), '07/15/2026');
		assert.equal(dateToString('2026-07-15', DATE_FORMAT, 'Asia/Tokyo'), '07/15/2026');
	});

	test('an unknown zone is UTC', () => {
		assert.equal(iso('2026-07-15 01:00:00', 'Not/AZone'), '2026-07-15T01:00:00.000Z');
		assert.equal(dateToString('2026-07-15', DATE_FORMAT, 'Not/AZone'), '07/15/2026');
	});

	test('impossible days and times are null', () => {
		for (const value of ['2026-02-30', '02/30/2026', '2026-07-15 25:00:00']) {
			assert.equal(stringToDate(value, 'America/Chicago'), null, value);
		}
	});

	test('the server time zone does not change the result', () => {
		const original = process.env.TZ;
		const results = new Set();
		try {
			for (const zone of ['UTC', 'America/Chicago', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
				process.env.TZ = zone;
				const parsed = stringToDate('2026-03-08 03:00:00', 'America/Chicago');
				results.add(
					`${parsed.toISOString()} ${dateToString(parsed, DATE_FORMAT, 'America/Chicago')}`,
				);
			}
		} finally {
			if (original === undefined) {
				delete process.env.TZ;
			} else {
				process.env.TZ = original;
			}
		}
		assert.deepEqual([...results], ['2026-03-08T08:00:00.000Z 03/08/2026']);
	});

	test('clock text takes the 24 hour and AM/PM forms', () => {
		assert.deepEqual(getClockByText('13:00:00'), [13, 0, 0]);
		assert.deepEqual(getClockByText('1:30 PM'), [13, 30, 0]);
		assert.deepEqual(getClockByText('12:00 am'), [0, 0, 0]);
		assert.equal(getClockByText('13:00 PM'), null);
		assert.equal(getClockByText('soon'), null);
	});

	test('only clock times are marked as UTC', () => {
		assert.equal(getUtcTimeByClockText('2026-12-24 05:54:59'), '2026-12-24T05:54:59Z');
		assert.equal(getUtcTimeByClockText('2026-12-24 00:00:00'), '2026-12-24 00:00:00');
		assert.equal(getUtcTimeByClockText('2026-12-24'), '2026-12-24');
		assert.equal(getUtcTimeByClockText(null), null);
	});
});
