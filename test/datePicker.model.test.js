import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	addDays,
	addMonths,
	clampDate,
	dateText,
	isDateDisabled,
	localToday,
	monthGrid,
	parseDate,
	weekColumn,
} from '../client/src/components/datePickerModel.ts';

test('parseDate takes real YYYY-MM-DD days only', () => {
	assert.deepEqual(parseDate('2028-02-29'), { year: 2028, month: 2, day: 29 });
	for (const bad of ['2026-02-29', '2026-13-01', '2026-1-5', '12/23/2026', '', undefined]) {
		assert.equal(parseDate(bad), null);
	}
});

test('month edges and leap years', () => {
	assert.equal(addDays('2026-12-31', 1), '2027-01-01');
	assert.equal(addDays('2028-03-01', -1), '2028-02-29');
	assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
	assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
	assert.equal(addMonths('2026-01-15', -1), '2025-12-15');
});

test('week start', () => {
	assert.equal(weekColumn('2026-12-23'), 3);
	assert.equal(weekColumn('2026-12-23', 1), 2);
	const sunday = monthGrid('2026-02-10');
	assert.equal(sunday.length, 6);
	assert.equal(sunday[0][0], '2026-02-01');
	assert.equal(monthGrid('2026-02-10', 1)[0][6], '2026-02-01');
	assert.equal(sunday.flat().filter(Boolean).length, 28);
});

test('DST days keep their date in any time zone', () => {
	const zone = process.env.TZ;
	for (const tz of ['America/Chicago', 'Australia/Lord_Howe', 'Pacific/Kiritimati']) {
		process.env.TZ = tz;
		for (const day of ['2026-03-08', '2026-10-04', '2026-11-01']) {
			assert.equal(addDays(addDays(day, 1), -1), day);
			assert.match(dateText(day, 'en-US', { day: 'numeric' }), new RegExp(`^${+day.slice(8)}$`));
		}
		assert.equal(localToday(new Date(2026, 2, 8, 23, 59)), '2026-03-08');
	}
	if (zone === undefined) delete process.env.TZ;
	else process.env.TZ = zone;
});

test('min, max and disabled days', () => {
	const model = { min: '2026-12-07', max: '2027-01-15', disabledDates: ['2026-12-25'] };
	for (const day of ['2026-12-06', '2026-12-25', '2027-01-16']) {
		assert.equal(isDateDisabled(day, model), true);
	}
	for (const day of ['2026-12-07', '2027-01-15']) {
		assert.equal(isDateDisabled(day, model), false);
	}
	assert.equal(clampDate('2025-01-01', model.min, model.max), model.min);
	assert.equal(clampDate('2025-01-01', 'bad'), '2025-01-01');
});
