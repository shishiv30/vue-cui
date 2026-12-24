import { DAY_MS } from '../../../helpers/time';

/**
 * Date picker inputs. Every date is `YYYY-MM-DD` text: a calendar day with no time zone.
 */
export interface DatePickerUiModel {
	/** Chosen day. Empty or invalid means none. */
	value?: string;
	/** First day that can be chosen. */
	min?: string;
	/** Last day that can be chosen. */
	max?: string;
	/** Single days that cannot be chosen. */
	disabledDates?: string[];
	/** First column of the week: 0 Sunday (default), 1 Monday. */
	weekStart?: 0 | 1;
	/** Day marked as today. Default: the visitor's local day, read in the browser only. */
	today?: string;
	/** Text above the control, also its accessible name. Default "Date". */
	label?: string;
	/** Shown when no day is chosen. Default "Select date". */
	placeholder?: string;
	/** When set, a hidden field with this name carries the value in a form. */
	name?: string;
	/** Turns the whole control off. */
	disabled?: boolean;
	/** Language of month and day names. Default `en-US`. */
	locale?: string;
	/** Extra class on the root. */
	className?: string;
}

export const datePickerMock: DatePickerUiModel = {
	value: '2026-12-23',
	min: '2026-12-07',
	max: '2027-02-15',
	disabledDates: ['2026-12-25'],
	today: '2026-12-21',
	label: 'Tour date',
};

interface DateParts {
	year: number;
	month: number;
	day: number;
}

// Day math runs on UTC milliseconds: every UTC day is 24 hours, so DST cannot move a date.
function toMs(year: number, month: number, day: number) {
	return new Date(Date.UTC(2000, 0, 1)).setUTCFullYear(year, month - 1, day);
}

function fromMs(ms: number) {
	const date = new Date(ms);
	const year = String(date.getUTCFullYear()).padStart(4, '0');
	const month = String(date.getUTCMonth() + 1).padStart(2, '0');
	const day = String(date.getUTCDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

/** Parts of a real `YYYY-MM-DD` day, else null (`2026-02-30` is null). */
export function parseDate(text: string | undefined): DateParts | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? '');
	if (!match) return null;
	const [year, month, day] = match.slice(1).map(Number);
	return fromMs(toMs(year, month, day)) === text ? { year, month, day } : null;
}

export function addDays(date: string, days: number): string {
	const { year, month, day } = parseDate(date)!;
	return fromMs(toMs(year, month, day) + days * DAY_MS);
}

/** Same day of another month, or that month's last day when it is shorter. */
export function addMonths(date: string, months: number): string {
	const { year, month, day } = parseDate(date)!;
	const last = new Date(toMs(year, month + months + 1, 0)).getUTCDate();
	return fromMs(toMs(year, month + months, Math.min(day, last)));
}

/** 0 to 6: how far the day is from the first column of its week. */
export function weekColumn(date: string, weekStart = 0): number {
	const { year, month, day } = parseDate(date)!;
	return (new Date(toMs(year, month, day)).getUTCDay() - weekStart + 7) % 7;
}

/** Six weeks for the month of `date`. Days of other months are empty strings. */
export function monthGrid(date: string, weekStart = 0): string[][] {
	const first = `${date.slice(0, 7)}-01`;
	const start = addDays(first, -weekColumn(first, weekStart));
	return Array.from({ length: 6 }, (_, week) =>
		Array.from({ length: 7 }, (_, column) => {
			const day = addDays(start, week * 7 + column);
			return day.startsWith(date.slice(0, 7)) ? day : '';
		}),
	);
}

/** Keeps a day inside `min` and `max`. Invalid limits are ignored. */
export function clampDate(date: string, min?: string, max?: string): string {
	if (parseDate(min) && date < min!) return min!;
	if (parseDate(max) && date > max!) return max!;
	return date;
}

export function isDateDisabled(date: string, model: DatePickerUiModel): boolean {
	return clampDate(date, model.min, model.max) !== date || !!model.disabledDates?.includes(date);
}

/** The local calendar day of `now`. */
export function localToday(now = new Date()): string {
	return fromMs(toMs(now.getFullYear(), now.getMonth() + 1, now.getDate()));
}

/** Names a day in words. It reads and writes in UTC, so the day never moves. */
export function dateText(
	date: string,
	locale: string | undefined,
	options: Intl.DateTimeFormatOptions,
): string {
	const parts = parseDate(date);
	if (!parts) return '';
	return new Intl.DateTimeFormat(locale || 'en-US', { ...options, timeZone: 'UTC' }).format(
		toMs(parts.year, parts.month, parts.day),
	);
}
