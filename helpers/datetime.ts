import { DAY_MS, HOUR_MS, MINUTE_MS } from './time';
/**
 * Zones: a value with `Z` or an offset keeps it. A value without one (date, date-time, US date,
 * clock time) is wall time in `timeZone` (IANA name, the listing's own zone), and formatting uses
 * the same zone. Default and unknown zone names: UTC. Never the server's or browser's zone.
 */

/** Every date we show. */
export const DATE_FORMAT = 'MM/DD/YYYY';

const US_DATE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
const ZONELESS = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/;
/** `13:00`, `13:00:00`, `1:00 PM`. */
const CLOCK = /^(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([ap])\.?m\.?)?$/i;

const formatters = new Map<string, Intl.DateTimeFormat | null>();

function getFormatterByZone(timeZone: string) {
	let formatter = formatters.get(timeZone);
	if (formatter === undefined) {
		try {
			formatter = new Intl.DateTimeFormat('en-US', {
				timeZone,
				hourCycle: 'h23',
				year: 'numeric',
				month: 'numeric',
				day: 'numeric',
				hour: 'numeric',
				minute: 'numeric',
				second: 'numeric',
			});
		} catch {
			formatter = null;
		}
		formatters.set(timeZone, formatter);
	}
	return formatter;
}

/** What a clock on the wall of `timeZone` shows: [year, month, day, hour, minute, second]. */
function getWallTimeByDate(date: Date, timeZone: string) {
	const formatter = timeZone === 'UTC' ? null : getFormatterByZone(timeZone);
	if (!formatter) {
		return [
			date.getUTCFullYear(),
			date.getUTCMonth() + 1,
			date.getUTCDate(),
			date.getUTCHours(),
			date.getUTCMinutes(),
			date.getUTCSeconds(),
		];
	}
	const parts = Object.fromEntries(
		formatter.formatToParts(date).map((part) => [part.type, Number(part.value)]),
	);
	return [parts.year, parts.month, parts.day, parts.hour % 24, parts.minute, parts.second];
}

/** The instant of a wall time in `timeZone`; null for an impossible day or time. */
function getDateByWallTime(
	[year, month, day, hour = 0, minute = 0, second = 0, ms = 0]: number[],
	timeZone: string,
) {
	const wall = Date.UTC(year, month - 1, day, hour, minute, second, ms);
	const check = new Date(wall);
	if (
		check.getUTCMonth() !== month - 1 ||
		check.getUTCDate() !== day ||
		hour > 23 ||
		minute > 59 ||
		second > 59
	) {
		return null;
	}
	const offsetAt = (instant: number) => {
		const [y, mo, d, h, mi, s] = getWallTimeByDate(new Date(instant), timeZone);
		return Date.UTC(y, mo - 1, d, h, mi, s) - Math.floor(instant / 1000) * 1000;
	};
	// The offset at the guess can differ from the one at the result (DST): look again there.
	return new Date(wall - offsetAt(wall - offsetAt(wall)));
}

/** A clock time as [hour, minute, second] on the 24 hour clock, or null. */
export function getClockByText(text: unknown) {
	const match = String(text ?? '')
		.trim()
		.match(CLOCK);
	if (!match) {
		return null;
	}
	const [, hours, minutes, seconds = '0', half] = match;
	let hour = Number(hours);
	if (half) {
		if (hour < 1 || hour > 12) {
			return null;
		}
		hour = (hour % 12) + (half.toLowerCase() === 'p' ? 12 : 0);
	}
	const clock = [hour, Number(minutes), Number(seconds)];
	return clock[0] > 23 || clock[1] > 59 || clock[2] > 59 ? null : clock;
}

/**
 * For a source whose zoneless clock times are UTC: marks them with `Z`. A midnight date-time and
 * a bare date are calendar days, so they stay as they are.
 */
export function getUtcTimeByClockText<T>(value: T) {
	const match = typeof value === 'string' ? value.trim().match(ZONELESS) : null;
	if (!match || match.slice(4).every((part) => !Number(part))) {
		return value;
	}
	return `${(value as string).trim().replace(' ', 'T')}Z`;
}

/**
 * Parse a date string into a Date, or null when invalid.
 * @param {string} dateString
 * @param {string} [timeZone] zone of a value that names none
 * @returns {Date|null}
 */
export function stringToDate(dateString: any, timeZone = 'UTC') {
	if (dateString == null || dateString === '') {
		return null;
	}
	const trimmed = String(dateString).trim();
	const usMatch = trimmed.match(US_DATE);
	if (usMatch) {
		const [, month, day, year] = usMatch;
		return getDateByWallTime([Number(year), Number(month), Number(day)], timeZone);
	}
	const zoneless = trimmed.match(ZONELESS);
	if (zoneless) {
		const [, year, month, day, hour = 0, minute = 0, second = 0, fraction = ''] = zoneless;
		const ms = Number(fraction.padEnd(3, '0').slice(0, 3));
		return getDateByWallTime([year, month, day, hour, minute, second, ms].map(Number), timeZone);
	}
	if (CLOCK.test(trimmed)) {
		const clock = getClockByText(trimmed);
		const today = getWallTimeByDate(new Date(), timeZone).slice(0, 3);
		return clock && getDateByWallTime([...today, ...clock], timeZone);
	}
	const parsed = new Date(trimmed);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toDate(value: any, timeZone = 'UTC') {
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? null : value;
	}
	if (typeof value === 'string') {
		return stringToDate(value, timeZone);
	}
	if (typeof value === 'number') {
		const parsed = new Date(value);
		return Number.isNaN(parsed.getTime()) ? null : parsed;
	}
	return null;
}

function pad2(value: any) {
	return String(value).padStart(2, '0');
}

function applyFormat(date: any, formatString: any, tokenEntries: any) {
	const tokenMap = Object.fromEntries(
		tokenEntries.map(([token, value]: [string, any]) => [
			token,
			token === 'YYYY' ? String(value) : pad2(value),
		]),
	);
	const tokens = tokenEntries
		.map(([token]: [string]) => token)
		.sort((a: any, b: any) => b.length - a.length);
	let result = formatString;
	for (const token of tokens) {
		result = result.replaceAll(token, tokenMap[token]);
	}
	return result;
}

/**
 * Format a date with tokens MM, DD, YYYY (e.g. MM/DD/YYYY).
 * @param {Date|string|number} date
 * @param {string} formatString
 * @param {string} [timeZone] zone the date is read and shown in
 * @returns {string}
 */
export function dateToString(date: any, formatString: any, timeZone = 'UTC') {
	const parsed = toDate(date, timeZone);
	if (!parsed) {
		return '';
	}
	const [year, month, day] = getWallTimeByDate(parsed, timeZone);
	return applyFormat(parsed, formatString, [
		['YYYY', year],
		['MM', month],
		['DD', day],
	]);
}

/**
 * Format a time with tokens HH, MM, SS (e.g. HH:MM:SS).
 * @param {Date|string|number} date
 * @param {string} formatString
 * @param {string} [timeZone] zone the time is read and shown in
 * @returns {string}
 */
export function timeToString(date: any, formatString: any, timeZone = 'UTC') {
	const parsed = toDate(date, timeZone);
	if (!parsed) {
		return '';
	}
	const [, , , hour, minute, second] = getWallTimeByDate(parsed, timeZone);
	return applyFormat(parsed, formatString, [
		['HH', hour],
		['MM', minute],
		['SS', second],
	]);
}

function calendarMonthGap(earlier: any, later: any) {
	let months =
		(later.getUTCFullYear() - earlier.getUTCFullYear()) * 12 +
		(later.getUTCMonth() - earlier.getUTCMonth());
	if (later.getUTCDate() < earlier.getUTCDate()) {
		months -= 1;
	}
	return Math.max(months, 0);
}

function calendarYearGap(earlier: any, later: any) {
	let years = later.getUTCFullYear() - earlier.getUTCFullYear();
	if (
		later.getUTCMonth() < earlier.getUTCMonth() ||
		(later.getUTCMonth() === earlier.getUTCMonth() && later.getUTCDate() < earlier.getUTCDate())
	) {
		years -= 1;
	}
	return Math.max(years, 0);
}

/**
 * Human-readable relative time between two dates.
 * @param {Date|string|number} date
 * @param {Date|string|number|null} [compareDate] defaults to now
 * @returns {string}
 */
export function timeDiff(date: any, compareDate = null) {
	const target = toDate(date);
	if (!target) {
		return '';
	}
	const reference = compareDate == null ? new Date() : toDate(compareDate);
	if (!reference) {
		return '';
	}

	const diffMs = target.getTime() - reference.getTime();
	const absMs = Math.abs(diffMs);
	const suffix = diffMs >= 0 ? 'soon' : 'ago';
	const earlier = diffMs >= 0 ? reference : target;
	const later = diffMs >= 0 ? target : reference;

	if (absMs < 5 * MINUTE_MS) {
		return 'Just Now';
	}

	const minutes = Math.floor(absMs / MINUTE_MS);
	if (absMs < HOUR_MS) {
		return `${minutes} min ${suffix}`;
	}

	const hours = Math.floor(absMs / HOUR_MS);
	if (absMs < 48 * HOUR_MS) {
		return `${hours} hr ${suffix}`;
	}

	const days = Math.floor(absMs / DAY_MS);
	if (days < 30) {
		return `${days} days ${suffix}`;
	}

	const months = calendarMonthGap(earlier, later);
	if (months < 12) {
		return `${months} monthes ${suffix}`;
	}

	const years = calendarYearGap(earlier, later);
	return `${years} years ago`;
}

/**
 * Plain length of time between two dates, no suffix: "7 minutes", "21 hours", "3 days",
 * "2 months", "1 year". Empty when a date is missing.
 * @param {Date|string|number} from
 * @param {Date|string|number|null} [to] defaults to now
 * @returns {string}
 */
export function durationText(from: any, to: any = null) {
	const start = toDate(from);
	const end = to == null ? new Date() : toDate(to);
	if (!start || !end) {
		return '';
	}
	const [earlier, later] = start <= end ? [start, end] : [end, start];
	const ms = later.getTime() - earlier.getTime();
	const unit = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'}`;
	if (ms < HOUR_MS) {
		return unit(Math.max(1, Math.floor(ms / MINUTE_MS)), 'minute');
	}
	if (ms < DAY_MS) {
		return unit(Math.floor(ms / HOUR_MS), 'hour');
	}
	const days = Math.floor(ms / DAY_MS);
	if (days < 30) {
		return unit(days, 'day');
	}
	const months = calendarMonthGap(earlier, later);
	if (months < 12) {
		return unit(Math.max(1, months), 'month');
	}
	return unit(calendarYearGap(earlier, later), 'year');
}
