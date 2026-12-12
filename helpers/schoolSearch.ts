// Pure: no IO. School search over local rows (data/schools/<st>.csv via client/src/utils/schoolCache.ts).
import { foldGeoText, geoSlug, getSchoolPath } from './geo';
import type { SchoolRow } from './schoolSync';

export type SchoolQuery = {
	level?: string[];
	mode?: string[];
	minRating?: number;
	/** Grades the school must teach: -1 preschool, 0 kindergarten, 1-12. */
	grades?: number[];
	/** Name words; every word must be in the school name. */
	name?: string[];
	/** [south, west, north, east] */
	bounds?: [number, number, number, number];
};

const MODE_WORDS: Record<string, string> = {
	public: 'public',
	charter: 'charter',
	private: 'private',
	catholic: 'private',
	christian: 'private',
	montessori: 'private',
};
// Level by phrase. "high" alone is not a level ("high crime"); "high school" is.
const LEVEL_PHRASES: [RegExp, string][] = [
	[
		/\b(pre-?school|pre-?k|daycare|day care|nursery|toddlers?|babies|baby|infants?|newborn)\b/,
		'preschool',
	],
	[/\b(elementary|elem|primary school|grade school|kindergart\w*|kinder)\b/, 'elementary'],
	[/\b(middle[\s-]*schools?|junior high|jr\.? high|tweens?)\b/, 'middle'],
	[/\b(high[\s-]*schools?|highschool|hs|teens?|teenagers?|freshman|sophomore)\b/, 'high'],
];
const KID_WORD =
	/\bmy\s+\d{1,2}[\s-]*(?:years?|yrs?|yo)\b|\b(kids?|child|children|son|sons|daughters?|boys?|girls?|grader|toddlers?|baby|teens?|teenagers?|family)\b/;
const SCHOOL_WORD = /\b(schools?|el|elem|hs|ms|academy|education|district|kindergart\w*|pre-?k)\b/;
// Strong wish for good schools: "top rated", "school is very important", "best school district".
const WANTS_GOOD =
	/\b(top|best|good|great|excellent|strong|quality|highly)[\s-]+(?:[a-z-]+\s+){0,2}(rated|ranked|schools?|elementary|middle|education|district)\b|\bhigh[\s-]*(rated|ranked)|\b(schools?|education)\b[^.]*\b(important|priority|matters?|key|must)\b|\b(important|priority|care about|matters?)\b[^.]*\b(schools?|education)\b/;
const GOOD_RATING = 8;

/** School level of a child's age: <5 preschool, 5-10 elementary, 11-13 middle, 14-18 high. */
function levelOfAge(age: number): string | null {
	if (age < 0 || age > 18) return null;
	return age < 5 ? 'preschool' : age <= 10 ? 'elementary' : age <= 13 ? 'middle' : 'high';
}

/** School level of a grade: 0 (K)-5 elementary, 6-8 middle, 9-12 high. */
function levelOfGrade(grade: number): string | null {
	if (grade < 0 || grade > 12) return null;
	return grade <= 5 ? 'elementary' : grade <= 8 ? 'middle' : 'high';
}

/**
 * School words of a query: level (by name, child's age or grade), mode, rating ("rated 7+";
 * "top rated", "schools matter" = 8+). Returns null when the text does not ask about schools.
 */
export function parseSchoolQuery(text: string): SchoolQuery | null {
	// Cut long input: the age-list patterns are quadratic on long digit runs.
	const t = text.slice(0, MAX_QUERY).toLowerCase();
	const kid = KID_WORD.test(t);
	const levels = new Set<string>();
	for (const [re, level] of LEVEL_PHRASES) if (re.test(t)) levels.add(level);
	// Ages count only next to kid words ("house 10 years old" is not a child).
	if (kid) {
		const ages = t.matchAll(
			/((?:\d{1,2}\s*(?:,|and|&|or)\s*)*\d{1,2})\s*-?\s*(?:years?|yrs?|yo|y\/o)\b/g,
		);
		// "ages 6 and 13", "son is 9", "kids 8 and 12"
		const lists = t.matchAll(
			/\b(?:ages?|aged|kids?|children|twins|sons?|daughters?|child|boys?|girls?)\s+(?:is\s+|are\s+|ages?\s+|aged\s+)?((?:\d{1,2}\s*(?:,|and|&|or)\s*)*\d{1,2})\b(?!\s*(?:bed|br|bath|ba|k\b|m\b|%|\+))/g,
		);
		for (const m of [...ages, ...lists]) {
			for (const n of m[1].match(/\d+/g) || []) {
				const level = levelOfAge(Number(n));
				if (level) levels.add(level);
			}
		}
	}
	const grades = new Set<number>();
	if (LEVEL_PHRASES[0][0].test(t)) grades.add(-1);
	if (/\b(kindergart\w*|kinder)\b/.test(t)) grades.add(0);
	for (const m of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)[\s-]*grade|\bgrade\s*(\d{1,2})\b/g)) {
		const level = levelOfGrade(Number(m[1] || m[2]));
		if (level) levels.add(level);
		if (level) grades.add(Number(m[1] || m[2]));
	}
	const words = t.split(/[^a-z0-9+-]+/).filter(Boolean);
	const mode = [...new Set(words.map((w) => MODE_WORDS[w]).filter(Boolean))];
	const rated = t.match(
		/\b(?:rated|rating|rate|score)\s*(?:of\s*|above\s*|over\s*|at least\s*|>=?\s*)?(\d{1,2})\s*\+?/,
	);
	let minRating = rated ? Math.min(10, Number(rated[1])) : 0;
	if (!minRating && WANTS_GOOD.test(t)) minRating = GOOD_RATING;
	// A mode word alone ("public transit", "private pool") is not about schools.
	if (!SCHOOL_WORD.test(t) && !kid && !levels.size && !minRating) return null;
	const q: SchoolQuery = {};
	if (levels.size) q.level = [...levels];
	if (mode.length) q.mode = mode;
	if (minRating) q.minRating = minRating;
	if (grades.size) q.grades = [...grades].sort((a, b) => a - b);
	return q;
}

const MAX_QUERY = 300;

const gradeOf = (g: string) => (/^p/i.test(g) ? -1 : /^k/i.test(g) ? 0 : Number(g));

/** Lowest and highest grade of a CCD grades field ("PK-5", "PK, K-8", "K"): PK -1, K 0. */
export function gradeRange(grades: string): [number, number] {
	const all = (grades.match(/pk|kg?|\d{1,2}/gi) || []).map(gradeOf);
	return all.length ? [Math.min(...all), Math.max(...all)] : [NaN, NaN];
}

/** "PK-5" → "Preschool, Kindergarten, Grade 1-5". Unknown fields stay as they are. */
export function gradesLabel(grades: string): string {
	const [lo, hi] = gradeRange(grades);
	if (Number.isNaN(lo)) return grades;
	const from = Math.max(lo, 1);
	return [
		lo <= -1 && 'Preschool',
		lo <= 0 && hi >= 0 && 'Kindergarten',
		hi >= 1 && (from === hi ? `Grade ${hi}` : `Grade ${from}-${hi}`),
	]
		.filter(Boolean)
		.join(', ');
}
// Accents folded like geo search ("Cañon" = "canon").
const norm = (s: string) =>
	foldGeoText(s)
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

export function filterSchools(rows: SchoolRow[], q: SchoolQuery): SchoolRow[] {
	const name = q.name?.map(norm).filter(Boolean);
	return rows.filter((r) => {
		if (
			q.level?.length &&
			!(q.level.includes('preschool') && /^p/i.test(r.grades)) &&
			!q.level.includes(r.level) &&
			!(r.level === 'combined' && q.level.some((l) => l !== 'preschool'))
		)
			return false;
		if (q.mode?.length && !q.mode.includes(r.mode)) return false;
		if (q.grades?.length) {
			const [lo, hi] = gradeRange(r.grades);
			if (!q.grades.some((g) => g >= lo && g <= hi)) return false;
		}
		if (q.minRating && !(Number(r.rating) >= q.minRating)) return false;
		if (name?.length) {
			// "Elsa England Elementary - Round Rock ISD": a word may name the district.
			const n = ` ${norm(r.name)} ${norm(r.district_name || '')} `;
			if (!name.every((w) => n.includes(` ${w}`))) return false;
		}
		if (q.bounds) {
			const [s, w, n, e] = q.bounds;
			const lat = Number(r.lat);
			const lng = Number(r.lng);
			if (lat < s || lat > n || lng < w || lng > e) return false;
		}
		return true;
	});
}

/** Geo the schools belong to: a state, city, zip, or a point with a radius (county, neighborhood). */
export type SchoolArea = { type: string; name: string; state: string; lat: number; lng: number };

// Area by radius around the geo center. A city or zip also keeps schools with its name or zip:
// suburbs often use the big city's mailing name (Lakeway schools say "Austin"). A city also
// keeps the schools of its namesake district (Round Rock ISD schools in Austin).
const RADIUS_KM: Record<string, number> = { city: 5, zipcode: 3, county: 30, neighborhood: 3 };

export function boundsAround(
	lat: number,
	lng: number,
	km: number,
): [number, number, number, number] {
	const dLat = km / 111;
	const dLng = km / (111 * Math.cos((lat * Math.PI) / 180));
	return [lat - dLat, lng - dLng, lat + dLat, lng + dLng];
}

/** Schools of an area matching the query, best rated first (unrated last, then by name). */
export function searchSchools(
	rows: SchoolRow[],
	area: SchoolArea,
	q: SchoolQuery,
	size = 5,
): SchoolRow[] {
	const city = norm(area.name);
	const km = RADIUS_KM[area.type];
	const [south, west, north, east] = km ? boundsAround(area.lat, area.lng, km) : [0, 0, 0, 0];
	const near = (r: SchoolRow) => {
		const lat = Number(r.lat);
		const lng = Number(r.lng);
		return lat >= south && lat <= north && lng >= west && lng <= east;
	};
	const inArea = !km
		? rows
		: rows.filter(
				(r) =>
					near(r) ||
					(area.type === 'city' &&
						(norm(r.city) === city || ` ${norm(r.district_name || '')} `.includes(` ${city} `))) ||
					(area.type === 'zipcode' && r.zip === area.name),
			);
	// No school reaches the wished rating: recommend the best there is.
	let hits = filterSchools(inArea, q);
	if (!hits.length && q.minRating) hits = filterSchools(inArea, { ...q, minRating: 0 });
	// Wished rating: best first. Otherwise nearest to the geo center first.
	const dist = (r: SchoolRow) => (Number(r.lat) - area.lat) ** 2 + (Number(r.lng) - area.lng) ** 2;
	return hits
		.sort(
			(a, b) =>
				(q.minRating
					? // School-id search first: the pick runs the home search in the school's boundary.
						Number(searchesBySchoolId(b)) - Number(searchesBySchoolId(a)) ||
						Number(b.rating || 0) - Number(a.rating || 0)
					: dist(a) - dist(b)) || a.name.localeCompare(b.name),
		)
		.slice(0, size);
}

/**
 * Listing page for a recommended school, searched by its SOA id (`/property/<st>/<city>/<soaId>_school`).
 * The server picks the search: a public school's attendance boundary, or homes within 5 mi of a
 * school without one (charter, private). No SOA id yet: homes in the school's city.
 */
export function schoolHref(r: SchoolRow): string | null {
	if (!r.city || !r.state) return null;
	if (searchesBySchoolId(r)) return `/property/${getSchoolPath(r.soa_id, r.city, r.state)}`;
	return `/property/${r.state.toLowerCase()}/${geoSlug(r.city.replace(/\s+city$/i, '').trim())}`;
}

/** True when the school's link searches homes by its SOA id (numeric only: it goes in the URL). */
export function searchesBySchoolId(r: SchoolRow): boolean {
	return /^\d+$/.test(r.soa_id) && !!r.city && !!r.state;
}

// Query words that are never part of a school name lookup.
const NOT_NAME = new Set([
	...Object.keys(MODE_WORDS),
	...(
		'preschool pre-k daycare elementary elem primary middle high junior secondary kindergarten ' +
		'kid kids child children son daughter twins teen teenager toddler baby family year years old yo ' +
		'grade grader magnet ' +
		'school schools district education in near close closer to the a an of for with and or my me we ' +
		'i is are have has want need looking buy house home homes houses rated rating score top best ' +
		'good great excellent strong quality highly important very priority matters'
	).split(' '),
]);

/** Words of the query that may name a school: not school vocabulary, not a number, not a place. */
export function schoolNameWords(text: string, places: string[]): string[] {
	const placeWords = new Set(places.flatMap((p) => norm(p).split(' ')));
	return norm(text.slice(0, MAX_QUERY))
		.split(' ')
		.filter((w) => w.length > 1 && !/^\d/.test(w) && !NOT_NAME.has(w) && !placeWords.has(w));
}
