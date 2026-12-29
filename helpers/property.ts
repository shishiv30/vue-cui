import { DATE_FORMAT, dateToString, getClockByText, stringToDate } from './datetime.js';
import { formatNumber } from './format';
import type { HistoryEntry, HistoryRow } from './types/listing';

/**
 * @param {unknown} groupedFeatures — object or JSON string from SOA
 * @returns {Record<string, string[]>|null}
 */
export function normalizeGroupedFeatures(groupedFeatures: any) {
	if (groupedFeatures == null) {
		return null;
	}
	let raw = groupedFeatures;
	if (typeof groupedFeatures === 'string') {
		try {
			raw = JSON.parse(groupedFeatures);
		} catch {
			return null;
		}
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return null;
	}
	return /** @type {Record<string, string[]>} */ raw;
}

/** A history entry → what the timeline shows. */
export function mapHistoryRow(entry: HistoryEntry, timeZone?: string): HistoryRow {
	const { date, kind, price, note } = entry;
	let subtitle = note;
	if (price !== undefined) {
		subtitle = typeof price === 'number' ? `$${formatNumber(price)}` : String(price);
	}
	const timestamp = stringToDate(date, timeZone)?.toISOString() ?? '';
	return { date: timestamp, title: kind || 'Record', subtitle };
}

/** History rows, newest first; rows without a date last. */
export function mapHistoriesToDatelist(entries: HistoryEntry[], timeZone?: string) {
	const rows = entries.map((entry) => mapHistoryRow(entry, timeZone));
	rows.sort((a, b) => b.date.localeCompare(a.date));
	return rows;
}

/**
 * Map sorted history rows to the `DetailBodyTimeline.vue` data shape.
 * @param {Array<{ date: string, title: string, subtitle: string }>} rows
 * @param {string} [timeZone] the listing's zone, for the shown date
 * @returns {{ heading: string, intro: string, entries: object[] }|null}
 */
export function mapHistoryRowsToTimelineComp(rows: any, timeZone?: string) {
	if (!Array.isArray(rows) || !rows.length) {
		return null;
	}
	return {
		heading: 'History',
		intro: '',
		entries: rows.map((row) => ({
			type: 'desc',
			date: dateToString(row.date, DATE_FORMAT, timeZone),
			text: row.title,
			price: row.subtitle || '',
		})),
	};
}

/**
 * `startAt` / `endAt` of one open house: its day plus its clock time, both local to the listing.
 * No `startDate` → no `startAt`; no time → the start of the day.
 */
function getOpenHouseTimesByRow(row: any, timeZone: string) {
	const day = dateToString(row.startDate, 'YYYY-MM-DD', timeZone);
	const endDay = dateToString(row.endDate, 'YYYY-MM-DD', timeZone) || day;
	const toTimestamp = (date: string, clock: number[]) =>
		stringToDate(
			`${date} ${clock.map((n) => String(n).padStart(2, '0')).join(':')}`,
			timeZone,
		)?.toISOString();
	const start = getClockByText(row.startTime);
	const end = getClockByText(row.endTime);
	return {
		...(day && { startAt: toTimestamp(day, start ?? [0, 0, 0]) }),
		...(endDay && end && { endAt: toTimestamp(endDay, end) }),
	};
}

/**
 * Open house rows to the `DetailBodyOpenHouses.vue` shape.
 * @param {unknown} openHouses
 * @param {string} [timeZone] the listing's zone: upstream times here are local wall time
 * @returns {{ heading: string, timeZone: string, items: object[] }|null}
 */
export function mapOpenHousesToComp(openHouses: any, timeZone = 'UTC') {
	if (!Array.isArray(openHouses) || !openHouses.length) {
		return null;
	}
	const items = openHouses
		.filter((row) => row && typeof row === 'object')
		.map((row) => ({ ...row, ...getOpenHouseTimesByRow(row, timeZone) }));
	if (!items.length) {
		return null;
	}
	return {
		heading: 'Open Houses',
		timeZone,
		items,
	};
}

/**
 * City schools (`schools/sortable`) → ListUiModel, or null when there are none.
 * Rating 0 means not rated. Third-party URLs are dropped (docs/api/school.md §6).
 */
export function mapCitySchools(raw: any) {
	const schools = Array.isArray(raw?.schools) ? raw.schools : [];
	if (!schools.length) {
		return null;
	}
	return {
		items: schools.map((school: any) => ({
			icon: 'icon-graduation-cap',
			theme: school.rating > 0 ? 'major' : '',
			sub: [school.level, school.districtName].filter(Boolean).join(' · '),
			title: school.rating > 0 ? `Rating ${school.rating}/10` : 'Not rated',
			desc: String(school.name || '').trim(),
		})),
	};
}

/**
 * Assigned schools of a point (`assignedSchools`) → ListUiModel, or null when there are none.
 * Distance is already in miles. Contract: docs/api/school.md §4.2.
 */
export function mapAssignedSchools(raw: any) {
	const schools = Array.isArray(raw?.assignedSchools) ? raw.assignedSchools : [];
	if (!schools.length) {
		return null;
	}
	return {
		items: schools.map((school: any) => ({
			icon: 'icon-graduation-cap',
			theme: school.rating > 0 ? 'major' : '',
			sub: [school.level, school.distance > 0 ? `${school.distance.toFixed(1)} mi` : '']
				.filter(Boolean)
				.join(' · '),
			title: school.rating > 0 ? `Rating ${school.rating}/10` : 'Not rated',
			desc: String(school.schoolName || '').trim(),
		})),
	};
}
