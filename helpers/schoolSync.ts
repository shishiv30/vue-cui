import { toCsv, guardCell, readCell } from './geoSync';
import { metersBetween } from './geo';
import {
	COORD_DRIFT_METERS,
	nameZipKey,
	normCity,
	normName,
	normStreet,
} from './schoolDiff';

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
	// From the NCES merge (mergeNces). locale / teachers / student_teacher_ratio: public schools only.
	'nces_status',
	'locale',
	'teachers',
	'student_teacher_ratio',
] as const;

/** `aka`: pipe-joined aliases from the sidecar (data/schools-enrich), packs only. */
export type SchoolRow = Record<(typeof SCHOOL_COLUMNS)[number], string> & { aka?: string };

/** Pack columns: base columns plus the sidecar `aka`. */
export const SCHOOL_PACK_COLUMNS = [...SCHOOL_COLUMNS, 'aka'] as const;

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
 * the SOA id. A row in `previous` keeps its rating when SOA was skipped this run; a SOA-only row
 * in `previous` is always kept.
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
	for (const p of previous) {
		const c = out.get(p.id);
		if (!soa.length && c && p.soa_id)
			Object.assign(c, {
				name: p.name,
				soa_id: p.soa_id,
				rating: p.rating,
				review_count: p.review_count,
				source: 'ccd+soa',
			});
		// SOA-only rows (no NCES id) are frozen: SOA is no longer the source, so they are kept as they are.
		else if (!c && !p.nces_id && (p.source === 'soa' || p.source === 'soa-frozen'))
			out.set(p.id, p);
	}
	return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** A cell value as written by `schoolsToCsv`, without the formula guard. */
export { readCell as readSchoolCell };

/** CSV text of the rows, header first (same writer as the geo CSVs), formula cells guarded. */
export function schoolsToCsv(rows: SchoolRow[]): string {
	const body = rows.map((r) => SCHOOL_COLUMNS.map((c) => guardCell(r[c] || '')));
	return toCsv([[...SCHOOL_COLUMNS], ...body]) + '\n';
}

/** Client school pack (GET /api/school/pack/:state): rows are arrays in SCHOOL_PACK_COLUMNS order. */
export const SCHOOL_PACK_FORMAT = 3;
export type SchoolPack = { format: number; state: string; version: string; rows: string[][] };

export function unpackSchoolRows(rows: string[][]): SchoolRow[] {
	return rows.map(
		(r) => Object.fromEntries(
				SCHOOL_PACK_COLUMNS.map((c, i) => [c, r[i] || '']).filter(([c, v]) => c !== 'aka' || v),
			) as SchoolRow,
	);
}

// ---------- NCES merge ----------

/** The NCES extra fields the merge uses (data/schools-nces/extra/<st>.csv, by nces_id). */
export type NcesExtraLite = {
	status: string;
	locale: string;
	teachers_fte: string;
	student_teacher_ratio: string;
};

export type NcesMergeStats = {
	matched: number;
	matchedByNameZip: number;
	added: number;
	skippedTerritory: number;
	skippedNoCoord: number;
	nameChanged: number;
	addressChanged: number;
	coordChanged: number;
};

const NCES_TERRITORIES = new Set(['AS', 'GU', 'MP', 'VI']);

// NCES private schools (PSS) are all caps: "85 CHESTER AVE" -> "85 Chester Ave".
const caseFix = (s: string) =>
	s && s === s.toUpperCase() && /[A-Z]{2}/.test(s)
		? s.toLowerCase().replace(/(^|[\s\-/(])([a-z])/g, (_m, a, b) => a + b.toUpperCase())
		: s;

/**
 * Merge our rows (A) with the NCES rows (B, helpers/ncesMap.ts). Rules:
 * our id always stays; nces_id comes from B; a name is replaced only when the normalized names
 * differ; street / city / zip: NCES wins; coordinates: NCES wins when more than 200 m apart
 * (or ours are missing); grades, level and mode / type stay ours. Rows only in B are added
 * (not territories, not without coordinates); rows only in A are kept. A row NCES changed gets
 * `+nces` in `source`; a new row has source `nces`.
 */
export function mergeNces(
	ours: SchoolRow[],
	nces: SchoolRow[],
	extras: Map<string, NcesExtraLite>,
): { rows: SchoolRow[]; stats: NcesMergeStats } {
	const stats: NcesMergeStats = {
		matched: 0,
		matchedByNameZip: 0,
		added: 0,
		skippedTerritory: 0,
		skippedNoCoord: 0,
		nameChanged: 0,
		addressChanged: 0,
		coordChanged: 0,
	};
	const byId = new Map(nces.map((b) => [b.id, b]));
	const byKey = new Map(nces.map((b) => [nameZipKey(b), b]));
	const used = new Set<string>();
	const out: SchoolRow[] = [];

	const addExtra = (row: SchoolRow, b: SchoolRow) => {
		const x = extras.get(b.id);
		if (!x) return;
		row.nces_status = x.status;
		if (b.source === 'nces-ccd') {
			row.locale = x.locale;
			row.teachers = x.teachers_fte;
			row.student_teacher_ratio = x.student_teacher_ratio;
		}
	};

	for (const a of ours) {
		let b = a.nces_id ? byId.get(a.nces_id) : undefined;
		if (!b && !a.nces_id) {
			const c = byKey.get(nameZipKey(a));
			if (c && !used.has(c.id)) {
				b = c;
				stats.matchedByNameZip++;
			}
		}
		const row = { ...a };
		out.push(row);
		if (!b) continue;
		used.add(b.id);
		stats.matched++;
		row.nces_id = b.nces_id;
		let changed = false;
		if (b.name && normName(a.name) !== normName(b.name)) {
			row.name = caseFix(b.name);
			stats.nameChanged++;
			changed = true;
		}
		let addr = false;
		if (b.street && normStreet(a.street) !== normStreet(b.street))
			((row.street = caseFix(b.street)), (addr = true));
		if (b.city && normCity(a.city) !== normCity(b.city))
			((row.city = caseFix(b.city)), (addr = true));
		if (b.zip && a.zip !== b.zip) ((row.zip = b.zip), (addr = true));
		if (addr) (stats.addressChanged++, (changed = true));
		if (b.lat && b.lng) {
			const m = metersBetween(a, b);
			if (Number.isNaN(m) || m > COORD_DRIFT_METERS) {
				row.lat = b.lat;
				row.lng = b.lng;
				stats.coordChanged++;
				changed = true;
			}
		}
		addExtra(row, b);
		if (changed && !row.source.split('+').includes('nces'))
			row.source += row.source ? '+nces' : 'nces';
	}

	for (const b of nces) {
		if (used.has(b.id) || (extras.get(b.id)?.status || 'open') !== 'open') continue;
		if (NCES_TERRITORIES.has(b.state)) {
			stats.skippedTerritory++;
			continue;
		}
		if (!b.lat || !b.lng) {
			stats.skippedNoCoord++;
			continue;
		}
		const row = {
			...b,
			name: caseFix(b.name),
			street: caseFix(b.street),
			city: caseFix(b.city),
			source: 'nces',
		};
		addExtra(row, b);
		out.push(row);
		stats.added++;
	}
	out.sort((x, y) => x.id.localeCompare(y.id));
	return { rows: out, stats };
}
