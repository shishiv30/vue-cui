import { toCsv } from './geoSync';

// Pure: no IO. scripts/sync-schools.mjs fetches the sources and writes data/schools/<st>.csv.
// Sources: NCES CCD directory via the Urban Institute Education Data API (public schools, no key)
// and our SOA school API (rating, reviews, private schools). Joined on the NCES school id.

export const SCHOOL_COLUMNS = [
	'id',
	'nces_id',
	'soa_id',
	'name',
	'level',
	'grades',
	'mode',
	'type',
	'district_id',
	'district_name',
	'street',
	'city',
	'state',
	'zip',
	'county_fips',
	'lat',
	'lng',
	'rating',
	'review_count',
	'enrollment',
	'source',
] as const;

export type SchoolRow = Record<(typeof SCHOOL_COLUMNS)[number], string>;

// CCD codes: https://educationdata.urban.org/documentation/schools.html
const CCD_LEVEL: Record<number, string> = {
	1: 'elementary',
	2: 'middle',
	3: 'high',
	4: 'combined',
};
const CCD_TYPE: Record<number, string> = {
	1: 'regular',
	2: 'special',
	3: 'vocational',
	4: 'alternative',
};
// 1 open, 3 new, 4 added, 5 changed agency, 8 reopened. 2 closed, 6 inactive, 7 future.
const CCD_OPEN = new Set([1, 3, 4, 5, 8]);

const grade = (g: number | null) =>
	g == null || g < -1 ? '' : g === -1 ? 'PK' : g === 0 ? 'K' : String(g);
const str = (v: unknown) => (v == null ? '' : String(v).trim());

export function emptySchool(): SchoolRow {
	return Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, ''])) as SchoolRow;
}

/** One CCD directory record → row, or null when the school is closed or has no location. */
export function fromCcd(r: any): SchoolRow | null {
	if (!CCD_OPEN.has(r.school_status) || r.latitude == null || r.longitude == null) return null;
	const low = grade(r.lowest_grade_offered);
	const high = grade(r.highest_grade_offered);
	return {
		...emptySchool(),
		id: str(r.ncessch),
		nces_id: str(r.ncessch),
		name: str(r.school_name),
		level: CCD_LEVEL[r.school_level] || 'other',
		grades: low && high ? `${low}-${high}` : '',
		mode: r.charter === 1 ? 'charter' : r.magnet === 1 ? 'magnet' : 'public',
		type: CCD_TYPE[r.school_type] || '',
		district_id: str(r.leaid),
		district_name: str(r.lea_name),
		street: str(r.street_location),
		city: str(r.city_location),
		state: str(r.state_location),
		zip: str(r.zip_location).slice(0, 5),
		county_fips: str(r.county_code),
		lat: str(r.latitude),
		lng: str(r.longitude),
		enrollment: r.enrollment > 0 ? String(r.enrollment) : '',
		source: 'ccd',
	};
}

function soaLevel(s: any): string {
	const n = [s.elementarySchoolInd, s.middleSchoolInd, s.highSchoolInd].filter(Boolean).length;
	if (n > 1) return 'combined';
	if (s.highSchoolInd) return 'high';
	if (s.middleSchoolInd) return 'middle';
	if (s.elementarySchoolInd) return 'elementary';
	return s.preSchoolInd ? 'preschool' : 'other';
}

/** One SOA school → row. */
export function fromSoa(s: any): SchoolRow {
	const nces = str(s.ncesId);
	const mode = str(s.type).toLowerCase();
	return {
		...emptySchool(),
		id: nces || `soa-${s.id}`,
		nces_id: nces,
		soa_id: str(s.id),
		name: str(s.name),
		level: soaLevel(s),
		grades: str(s.level),
		mode: mode === 'charter' || mode === 'private' ? mode : 'public',
		district_id: str(s.districtNcesId),
		district_name: str(s.districtName),
		street: str(s.street),
		city: str(s.city),
		state: str(s.state),
		zip: str(s.zip).slice(0, 5),
		lat: str(s.location?.lat),
		lng: str(s.location?.lon),
		rating: s.rating > 0 ? String(s.rating) : '',
		review_count: s.reviewCount > 0 ? String(s.reviewCount) : '',
		source: 'soa',
	};
}

/**
 * Merge rows by id. CCD wins for identity, location and district; SOA adds rating, reviews and
 * the SOA id. A row only in `previous` keeps its rating when SOA was skipped this run.
 */
export function mergeSchools(
	ccd: SchoolRow[],
	soa: SchoolRow[],
	previous: SchoolRow[] = [],
): SchoolRow[] {
	const out = new Map<string, SchoolRow>();
	for (const r of ccd) out.set(r.id, r);
	for (const s of soa) {
		const c = out.get(s.id);
		if (!c) {
			out.set(s.id, s);
			continue;
		}
		c.soa_id = s.soa_id;
		c.name = s.name || c.name; // SOA has the display name; CCD uses uppercase abbreviations
		c.rating = s.rating;
		c.review_count = s.review_count;
		if (s.mode === 'charter') c.mode = 'charter';
		c.source = 'ccd+soa';
	}
	if (!soa.length) {
		for (const p of previous) {
			const c = out.get(p.id);
			if (c && p.soa_id)
				Object.assign(c, {
					name: p.name,
					soa_id: p.soa_id,
					rating: p.rating,
					review_count: p.review_count,
					source: 'ccd+soa',
				});
			else if (!c && p.source === 'soa') out.set(p.id, p);
		}
	}
	return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

// A text cell starting with = + - @ (or tab / CR) runs as a formula when the CSV opens in a
// spreadsheet: it is written with a leading ' and read back without it. Numbers (-97.7) stay as-is.
const FORMULA_START = /^[=+\-@\t\r]/;
const guardCell = (v: string) =>
	FORMULA_START.test(v) && !Number.isFinite(Number(v)) ? `'${v}` : v;

/** A cell value as written by `schoolsToCsv`, without the formula guard. */
export function readSchoolCell(v: string | undefined): string {
	return v && v[0] === "'" && FORMULA_START.test(v.slice(1)) ? v.slice(1) : v || '';
}

/** CSV text of the rows, header first (same writer as the geo CSVs), formula cells guarded. */
export function schoolsToCsv(rows: SchoolRow[]): string {
	const body = rows.map((r) => SCHOOL_COLUMNS.map((c) => guardCell(r[c] || '')));
	return toCsv([[...SCHOOL_COLUMNS], ...body]) + '\n';
}

/** Client school pack (GET /api/school/pack/:state): rows are arrays in SCHOOL_COLUMNS order. */
export const SCHOOL_PACK_FORMAT = 1;
export type SchoolPack = { format: number; state: string; version: string; rows: string[][] };

export function unpackSchoolRows(rows: string[][]): SchoolRow[] {
	return rows.map(
		(r) => Object.fromEntries(SCHOOL_COLUMNS.map((c, i) => [c, r[i] || ''])) as SchoolRow,
	);
}
