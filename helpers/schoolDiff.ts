import type { SchoolRow } from './schoolSync';

// Pure: no IO. scripts/schools-diff.mjs reads both datasets and writes data/schools-diff/.
// A = ours (data/schools/<st>.csv), B = NCES (data/schools-nces/<st>.csv + extra status).

export const DIFF_TYPES = [
	'only_in_ours',
	'only_in_nces',
	'closed_in_nces',
	'id_mismatch',
	'name',
	'address',
	'grades',
	'level',
	'mode_type',
	'coord_drift',
] as const;
export type DiffType = (typeof DIFF_TYPES)[number];

export type SchoolDiff = {
	type: DiffType;
	nces_id: string;
	a_id: string;
	b_id: string;
	a: Record<string, string>;
	b: Record<string, string>;
	meters?: number;
};

export const COORD_DRIFT_METERS = 200;

const WORDS: Record<string, string> = {
	sch: '',
	school: '',
	schl: '',
	elem: 'elementary',
	elm: 'elementary',
	mid: 'middle',
	jr: 'junior',
	sr: 'senior',
	hs: 'high',
	ms: 'middle',
	es: 'elementary',
	el: 'elementary',
	ctr: 'center',
	centre: 'center',
	acad: 'academy',
	int: 'intermediate',
	intermed: 'intermediate',
	prim: 'primary',
	st: 'saint',
	mt: 'mount',
	ft: 'fort',
	and: '',
	the: '',
	of: '',
};

/** Case, punctuation and common abbreviations removed: "ST. JOHN ELEM SCH" = "Saint John Elementary School". */
export function normName(s: string): string {
	return String(s || '')
		.toLowerCase()
		.replace(/&/g, ' ')
		.replace(/[^a-z0-9 ]+/g, ' ')
		.split(/\s+/)
		.map((w) => (w in WORDS ? WORDS[w] : w))
		.filter(Boolean)
		.join('');
}

const STREET: Record<string, string> = {
	street: 'st',
	avenue: 'ave',
	road: 'rd',
	drive: 'dr',
	boulevard: 'blvd',
	lane: 'ln',
	court: 'ct',
	place: 'pl',
	highway: 'hwy',
	parkway: 'pkwy',
	circle: 'cir',
	north: 'n',
	south: 's',
	east: 'e',
	west: 'w',
	suite: 'ste',
	route: 'rt',
	trail: 'trl',
	way: 'wy',
};

/** Street key: case, punctuation and street suffix / direction words removed. */
export function normStreet(s: string): string {
	return String(s || '')
		.toLowerCase()
		.replace(/[^a-z0-9 ]+/g, ' ')
		.split(/\s+/)
		.map((w) => STREET[w] || w)
		.join('');
}

export const normCity = (s: string) =>
	String(s || '')
		.toLowerCase()
		.replace(/\bsaint\b/g, 'st')
		.replace(/[^a-z0-9]+/g, '');

/** Grades as "lo-hi": "PK, K-8" and "PK-8" give "PK-8"; "K-12" stays; blanks stay blank. */
export function normGrades(s: string): string {
	const t = String(s || '')
		.toUpperCase()
		.replace(/\s+/g, '');
	if (!t) return '';
	const parts = t.split(',').flatMap((p) => p.split('-'));
	return parts.length === 1 ? parts[0] : `${parts[0]}-${parts[parts.length - 1]}`;
}

// PSS only knows elementary / secondary / combined: middle counts as elementary there.
// Preschool and "other" never count as a level.
export function normLevel(level: string, source: string): string {
	if (source === 'nces-pss' && level === 'middle') return 'elementary';
	return level;
}

/** Magnet is not in the 2025-26 CCD directory: it counts as public. */
const normMode = (m: string) => (m === 'magnet' ? 'public' : m);

/** Meters between two points (haversine); NaN when a coordinate is missing. */
export function meters(a: SchoolRow, b: SchoolRow): number {
	const [la1, lo1, la2, lo2] = [a.lat, a.lng, b.lat, b.lng].map((v) =>
		v === '' ? NaN : Number(v),
	);
	const rad = Math.PI / 180;
	const h =
		Math.sin(((la2 - la1) * rad) / 2) ** 2 +
		Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(((lo2 - lo1) * rad) / 2) ** 2;
	return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const pick = (r: SchoolRow, keys: (keyof SchoolRow)[]) =>
	Object.fromEntries(keys.map((k) => [k, r[k]]));

/** Differences of one matched pair (A ours, B NCES). `status` is the NCES status (open, closed, ...). */
export function diffPair(a: SchoolRow, b: SchoolRow, status: string): SchoolDiff[] {
	const out: SchoolDiff[] = [];
	const nces_id = b.nces_id;
	const add = (type: DiffType, keys: (keyof SchoolRow)[], extra: Partial<SchoolDiff> = {}) =>
		out.push({
			type,
			nces_id,
			a_id: a.id,
			b_id: b.id,
			a: pick(a, keys),
			b: pick(b, keys),
			...extra,
		});

	// Our id is the school id (helpers/schoolId.ts), not the NCES id: compare the NCES ids.
	if (a.nces_id !== b.nces_id) add('id_mismatch', ['id', 'nces_id', 'soa_id']);
	if (status === 'closed' || status === 'inactive')
		out.push({
			type: 'closed_in_nces',
			nces_id,
			a_id: a.id,
			b_id: b.id,
			a: { name: a.name, city: a.city, source: a.source },
			b: { name: b.name, status },
		});
	if (normName(a.name) !== normName(b.name)) add('name', ['name']);
	if (
		normStreet(a.street) !== normStreet(b.street) ||
		normCity(a.city) !== normCity(b.city) ||
		a.zip !== b.zip
	)
		add('address', ['street', 'city', 'zip']);
	if (normGrades(a.grades) !== normGrades(b.grades) && a.grades && b.grades)
		add('grades', ['grades']);
	if (normLevel(a.level, b.source) !== normLevel(b.level, b.source) && a.level && b.level)
		add('level', ['level']);
	if (normMode(a.mode) !== normMode(b.mode) || (a.type && b.type && a.type !== b.type))
		add('mode_type', ['mode', 'type']);
	const m = meters(a, b);
	if (m > COORD_DRIFT_METERS) add('coord_drift', ['lat', 'lng'], { meters: Math.round(m) });
	return out;
}

/** Fallback key for A rows without nces_id. */
export const nameZipKey = (r: SchoolRow) => `${normName(r.name)}|${r.zip}`;
