import { DAY_MS, HOUR_MS, MINUTE_MS } from './time';
/**
 * Everything here is UTC: upstream sends UTC date-times with no zone, and parsing or
 * formatting in local time would change the dates with the server's or browser's time zone.
 */

/**
 * Parse a date string into a Date, or null when invalid. No zone means UTC.
 * @param {string} dateString
 * @returns {Date|null}
 */
export function stringToDate(dateString: any) {
	if (dateString == null || dateString === '') {
		return null;
	}
	const trimmed = String(dateString).trim();
	const usMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
	if (usMatch) {
		const [, month, day, year] = usMatch;
		const usDate = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
		return Number.isNaN(usDate.getTime()) ? null : usDate;
	}
	const timeMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
	if (timeMatch) {
		const [, hours, minutes, seconds = '0'] = timeMatch;
		const hour = Number(hours);
		const minute = Number(minutes);
		const second = Number(seconds);
		if (hour > 23 || minute > 59 || second > 59) {
			return null;
		}
		const today = new Date();
		const timeDate = new Date(
			Date.UTC(
				today.getUTCFullYear(),
				today.getUTCMonth(),
				today.getUTCDate(),
				hour,
				minute,
				second,
			),
		);
		return Number.isNaN(timeDate.getTime()) ? null : timeDate;
	}
	const zoneless = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/);
	const parsed = new Date(zoneless ? `${zoneless[1]}T${zoneless[2]}Z` : trimmed);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toDate(value: any) {
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? null : value;
	}
	if (typeof value === 'string') {
		return stringToDate(value);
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
 * @returns {string}
 */
export function dateToString(date: any, formatString: any) {
	const parsed = toDate(date);
	if (!parsed) {
		return '';
	}
	return applyFormat(parsed, formatString, [
		['YYYY', parsed.getUTCFullYear()],
		['MM', parsed.getUTCMonth() + 1],
		['DD', parsed.getUTCDate()],
	]);
}

/**
 * Format a time with tokens HH, MM, SS (e.g. HH:MM:SS).
 * @param {Date|string|number} date
 * @param {string} formatString
 * @returns {string}
 */
export function timeToString(date: any, formatString: any) {
	const parsed = toDate(date);
	if (!parsed) {
		return '';
	}
	return applyFormat(parsed, formatString, [
		['HH', parsed.getUTCHours()],
		['MM', parsed.getUTCMinutes()],
		['SS', parsed.getUTCSeconds()],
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
