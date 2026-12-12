import { toCsv, guardCell } from './geoSync';
import { emptySchool, type SchoolRow } from './schoolSync';

// Pure: no IO. scripts/nces-build.mjs reads the official NCES files (CCD directory, PSS, EDGE
// geocodes) and writes data/schools-nces/<st>.csv (SCHOOL_COLUMNS) plus
// data/schools-nces/extra/<st>.csv (NCES_EXTRA_COLUMNS). Records are plain objects keyed by the
// NCES column names.

/** NCES fields that are not part of the UI model; kept for later, keyed by nces_id. */
export const NCES_EXTRA_COLUMNS = [
	'nces_id',
	'status', // open | closed | inactive | future (PSS rows are always open)
	'phone',
	'website',
	'locale', // urban-centric locale code, 11..43
	'county_name',
	'enrollment',
	'teachers_fte',
	'student_teacher_ratio',
	'free_lunch', // CCD free lunch qualified count
	'reduced_lunch', // CCD reduced-price lunch qualified count
	'nslp_status', // CCD National School Lunch Program status text
	'virtual', // CCD virtual status text
	'source',
] as const;

export type NcesExtraRow = Record<(typeof NCES_EXTRA_COLUMNS)[number], string>;

/** Location from EDGE (or the PSS file itself). */
export type NcesGeo = {
	lat: string;
	lng: string;
	locale: string;
	county_fips: string;
	county_name: string;
};

/** CCD numbers that come from the membership, staff and lunch files, by nces id. */
export type CcdStats = { enrollment?: number; teachers?: number; free?: number; reduced?: number };

type Rec = Record<string, string | undefined>;

const str = (v: unknown) => (v == null ? '' : String(v).trim());
const positive = (v: unknown) => {
	const n = Number(v);
	return Number.isFinite(n) && n > 0 ? n : 0;
};
// 34.260200 -> 34.2602
const coord = (v: unknown) => {
	const n = Number(v);
	return str(v) !== '' && Number.isFinite(n) && n !== 0 ? String(n) : '';
};

export function emptyExtra(): NcesExtraRow {
	return Object.fromEntries(NCES_EXTRA_COLUMNS.map((c) => [c, ''])) as NcesExtraRow;
}

/** CSV text of the extra rows, header first, formula cells guarded. */
export function extraToCsv(rows: NcesExtraRow[]): string {
	const body = rows.map((r) => NCES_EXTRA_COLUMNS.map((c) => guardCell(r[c] || '')));
	return toCsv([[...NCES_EXTRA_COLUMNS], ...body]) + '\n';
}

// ---------- EDGE ----------

/** EDGE public school line (pipe-delimited, no header) -> nces id and location. */
export function parseEdgePublicLine(line: string): { id: string; geo: NcesGeo } | null {
	const c = line.split('|');
	if (c.length < 14 || !c[0]) return null;
	return {
		id: c[0].trim(),
		geo: {
			lat: coord(c[12]),
			lng: coord(c[13]),
			locale: str(c[11]),
			county_fips: str(c[9]),
			county_name: str(c[10]),
		},
	};
}

/** EDGE private school dbf record -> pss id and location. */
export function parseEdgePrivate(r: Rec): { id: string; geo: NcesGeo } | null {
	if (!r.PPIN) return null;
	return {
		id: str(r.PPIN),
		geo: {
			lat: coord(r.LAT),
			lng: coord(r.LON),
			locale: str(r.LOCALE),
			county_fips: r.STFIP && r.CNTY ? str(r.STFIP) + str(r.CNTY) : '',
			county_name: str(r.NAMELSAD),
		},
	};
}

// ---------- CCD ----------

const CCD_LEVEL: Record<string, string> = {
	Elementary: 'elementary',
	Middle: 'middle',
	High: 'high',
	Secondary: 'high',
	Other: 'combined', // same as fromCcd: Urban school_level 4
	Prekindergarten: 'preschool',
};
const CCD_TYPE: Record<string, string> = {
	'Regular School': 'regular',
	'Special Education School': 'special',
	'Career and Technical School': 'vocational',
	'Alternative School': 'alternative',
};
const CCD_STATUS: Record<string, string> = {
	Open: 'open',
	New: 'open',
	Added: 'open',
	'Changed Boundary/Agency': 'open',
	Reopened: 'open',
	Closed: 'closed',
	Inactive: 'inactive',
	Future: 'future',
};

/** CCD GSLO / GSHI code: PK, KG, 01..13, UG; M and N (missing, not applicable) give ''. */
export function ccdGrade(code: string | undefined): string {
	const c = str(code).toUpperCase();
	if (c === 'PK' || c === 'UG') return c;
	if (c === 'KG') return 'K';
	return /^\d+$/.test(c) ? String(Number(c)) : '';
}

/** CCD directory record (2025-26 layout) -> UI row plus extra fields. Closed schools are kept. */
export function fromNcesCcd(
	r: Rec,
	geo?: NcesGeo,
	stats: CcdStats = {},
): { school: SchoolRow; extra: NcesExtraRow } {
	const low = ccdGrade(r.GSLO);
	const high = ccdGrade(r.GSHI);
	const enrollment = positive(stats.enrollment);
	const teachers = positive(stats.teachers);
	const id = str(r.NCESSCH);
	const school: SchoolRow = {
		...emptySchool(),
		id,
		nces_id: id,
		name: str(r.SCH_NAME),
		level: CCD_LEVEL[str(r.LEVEL)] || 'other',
		grades: low && high ? `${low}-${high}` : '',
		mode: str(r.CHARTER_TEXT) === 'Yes' ? 'charter' : 'public',
		type: CCD_TYPE[str(r.SCH_TYPE_TEXT)] || '',
		district_id: str(r.LEAID),
		district_name: str(r.LEA_NAME),
		street: str(r.LSTREET1) || str(r.MSTREET1),
		city: str(r.LCITY) || str(r.MCITY),
		state: str(r.LSTATE) || str(r.MSTATE) || str(r.ST),
		zip: (str(r.LZIP) || str(r.MZIP)).slice(0, 5),
		county_fips: geo?.county_fips || '',
		lat: geo?.lat || '',
		lng: geo?.lng || '',
		enrollment: enrollment ? String(enrollment) : '',
		source: 'nces-ccd',
	};
	const extra: NcesExtraRow = {
		...emptyExtra(),
		nces_id: id,
		status: CCD_STATUS[str(r.SY_STATUS_TEXT)] || 'open',
		phone: str(r.PHONE),
		website: str(r.WEBSITE),
		locale: geo?.locale || '',
		county_name: geo?.county_name || '',
		enrollment: school.enrollment,
		teachers_fte: teachers ? String(teachers) : '',
		student_teacher_ratio: enrollment && teachers ? (enrollment / teachers).toFixed(1) : '',
		free_lunch: stats.free != null ? String(stats.free) : '',
		reduced_lunch: stats.reduced != null ? String(stats.reduced) : '',
		nslp_status: str(r.NSLP_STATUS_TEXT),
		virtual: str(r.VIRTUAL_TEXT),
		source: 'nces-ccd',
	};
	return { school, extra };
}

// ---------- PSS ----------

const PSS_LEVEL: Record<string, string> = { '1': 'elementary', '2': 'high', '3': 'combined' };

/** PSS LOGR / HIGR recode: 1 ungraded, 2 PK, 3 K, 4 TK, 5 transitional 1st, 6..17 = grades 1..12. */
export function pssGrade(code: string | undefined): string {
	const n = Number(str(code));
	if (!Number.isInteger(n) || n < 1) return '';
	if (n === 1) return 'UG';
	if (n === 2) return 'PK';
	if (n === 3 || n === 4) return 'K';
	if (n === 5) return '1';
	return n <= 17 ? String(n - 5) : '';
}

/** PSS public-use record (PSS 2023-24 layout) -> UI row plus extra fields. EDGE geo wins over the file's own. */
export function fromNcesPss(r: Rec, geo?: NcesGeo): { school: SchoolRow; extra: NcesExtraRow } {
	const low = pssGrade(r.LOGR2024);
	const high = pssGrade(r.HIGR2024);
	const id = str(r.PPIN);
	const enrollment = positive(r.NUMSTUDS);
	const teachers = positive(r.NUMTEACH);
	const ratio = positive(r.STTCH_RT);
	const lat = geo?.lat || coord(r.LATITUDE24);
	const lng = geo?.lng || coord(r.LONGITUDE24);
	const school: SchoolRow = {
		...emptySchool(),
		id,
		nces_id: id,
		name: str(r.PINST),
		level: PSS_LEVEL[str(r.LEVEL)] || 'other',
		grades: low && high ? `${low}-${high}` : '',
		mode: 'private',
		street: str(r.PADDRS),
		city: str(r.PCITY),
		state: str(r.PSTABB),
		zip: str(r.PZIP).slice(0, 5),
		county_fips: geo?.county_fips || str(r.PCNTY24),
		lat,
		lng,
		enrollment: enrollment ? String(enrollment) : '',
		source: 'nces-pss',
	};
	const extra: NcesExtraRow = {
		...emptyExtra(),
		nces_id: id,
		status: 'open',
		phone: str(r.PPHONE),
		locale: geo?.locale || str(r.ULOCALE24),
		county_name: geo?.county_name || str(r.PCNTNM),
		enrollment: school.enrollment,
		teachers_fte: teachers ? String(teachers) : '',
		student_teacher_ratio: ratio ? ratio.toFixed(1) : '',
		source: 'nces-pss',
	};
	return { school, extra };
}
