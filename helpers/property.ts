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
export function mapHistoryRow(entry: HistoryEntry): HistoryRow {
	const { date, kind, price, note } = entry;
	let subtitle = note;
	if (price !== undefined) {
		subtitle = typeof price === 'number' ? `$${formatNumber(price)}` : String(price);
	}
	return { date, title: kind || 'Record', subtitle };
}

/** History rows, newest first. */
export function mapHistoriesToDatelist(entries: HistoryEntry[]) {
	const rows = entries.map(mapHistoryRow);
	rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
	return rows;
}

/**
 * Map sorted history rows to the `DetailBodyTimeline.vue` data shape.
 * @param {Array<{ date: string, title: string, subtitle: string }>} rows
 * @returns {{ heading: string, intro: string, entries: object[] }|null}
 */
export function mapHistoryRowsToTimelineComp(rows: any) {
	if (!Array.isArray(rows) || !rows.length) {
		return null;
	}
	return {
		heading: 'History',
		intro: '',
		entries: rows.map((row) => ({
			type: 'desc',
			date: row.date,
			text: row.title,
			price: row.subtitle || '',
		})),
	};
}

/**
 * Open house rows to the `DetailBodyOpenHouses.vue` shape.
 * @param {unknown} openHouses
 * @returns {{ heading: string, items: object[] }|null}
 */
export function mapOpenHousesToComp(openHouses: any) {
	if (!Array.isArray(openHouses) || !openHouses.length) {
		return null;
	}
	const items = openHouses.filter((row) => row && typeof row === 'object');
	if (!items.length) {
		return null;
	}
	return {
		heading: 'Open Houses',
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
