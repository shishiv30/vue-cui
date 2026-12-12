import { POI_BRANDS, POI_CATEGORIES, POI_CATEGORY_BY_KEY } from './poiCategories';
import { boundsAround } from './schoolSearch';
import type { PoiRow } from './poiSync';
import { mapCoordsQuery } from './url';
import { foldGeoText, geoDistance, titleCase } from './geo';

/**
 * POI intent in a search phrase: a named place ("near Google", workplace) or a kind of place
 * ("near a gym"). Pure. The geo canvas parser (extract.ts) confirms an anchor against the cached
 * anchors (`findAnchors`) and drops names that are places. Cases: test/fixtures/poiSearchCases.js.
 */
export type PoiQuery = {
	kind: 'anchor' | 'category';
	/** Lowercase name: the anchor, or the brand of a category ("whole foods"). */
	name?: string;
	/** Category keys (helpers/poiCategories.ts). */
	categoryIds: string[];
	radiusMiles: number;
	/** Span of "near …" in the text, for the chip. */
	start: number;
	end: number;
};

const ANCHOR_MILES = 3;
const WALK_MILES = 1;
const MAX_MILES = 10;
const KM_PER_MILE = 1.609344;

const NEAR =
	/\b(?:near(?:by)?|close(?:r)? to|next to|walk(?:ing)?(?: distance)?(?: to| from)?|walkable to|commute to|minutes (?:from|to))\s+/i;
const WALK = /\bwalk(?:ing|able)?\b/i;
const WORK =
	/^(?:(?:my|our)\s+)?(?:work|office|job|workplace|employer|company)\s+(?:at|is|in)?\s*/i;
const ARTICLE = /^(?:the|a|an|some|good|great|nice|lots of|many)\s+/i;
const STOP =
	/\s+(?:in|within|around|at|for|with|under|over|and|or|that|which|so)\b|,|;|\.|\s+\d|$/i;
const WITHIN = /\bwithin\s+(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)\b/i;
const SCHOOL = /\b(?:schools?|elementary|middle|high school|preschool|pre-?k|kindergarten)\b/i;
// Words after "near" that are not a named place.
const NOT_ANCHOR =
	/^(?:in|at|of|to|from|me|my|here|there|it|this|that|downtown|uptown|midtown|city|center|centre|town|family|friends|home|work|office|job|the city|where|by|good|great|nice|best|top|cheap|new|\$)\b/i;

const norm = (s: string) =>
	foldGeoText(s)
		.replace(/[-_/]+/g, ' ')
		.replace(/[^a-z0-9' &]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

// Longest words first, so "dog park" wins over "park" and "coffee shop" over "coffee".
const WORDS = POI_CATEGORIES.flatMap((c) => c.words.map((w) => ({ w, key: c.key }))).sort(
	(a, b) => b.w.length - a.w.length,
);
const BRANDS = Object.keys(POI_BRANDS).sort((a, b) => b.length - a.length);

/** Category keys spelled out at the start of `text` ("coffee shops and parks"), in order. */
function leadingCategories(text: string): { keys: string[]; last: string } {
	const keys: string[] = [];
	let last = '';
	let rest = text;
	for (;;) {
		rest = rest.replace(ARTICLE, '');
		const hit = WORDS.find(({ w }) => rest === w || rest.startsWith(`${w} `));
		if (!hit) break;
		if (!keys.includes(hit.key)) keys.push(hit.key);
		last = hit.w;
		rest = rest.slice(hit.w.length).trim();
		const joint = rest.match(/^(?:and|or|&|,)\s*/);
		if (!joint) break;
		rest = rest.slice(joint[0].length);
	}
	return { keys, last };
}

/** Category key of a trailing category word in a name ("stanford university" → university). */
function trailingCategory(name: string): string | undefined {
	return WORDS.find(({ w }) => name.endsWith(` ${w}`))?.key;
}

export function parsePoiQuery(text: string, places: string[] = []): PoiQuery | null {
	const near = text.match(NEAR);
	if (!near || near.index === undefined) return null;
	const start = near.index;
	const from = near.index + near[0].length;
	const rawTail = text.slice(from);
	// Category chips end where the POI words end: " in <place>", "within", a comma or a number.
	const cut = rawTail.search(/\s+(?:in|within)\b|,|;|\.\s|\s+\d/i);
	const end = from + (cut < 0 ? rawTail.length : cut);
	const workplace = WORK.test(rawTail);
	const tail = rawTail.replace(WORK, '').replace(ARTICLE, '');
	const lead = from + rawTail.length - tail.length;

	const within = text.match(WITHIN);
	const pick = (fallback: number) =>
		Math.min(
			MAX_MILES,
			within
				? Number(within[1])
				: WALK.test(near[0]) || WALK.test(text)
					? WALK_MILES
					: workplace
						? ANCHOR_MILES
						: fallback,
		);

	// A kind of place: "a gym", "coffee shops and parks".
	const lower = norm(tail);
	const { keys, last } = workplace ? { keys: [], last: '' } : leadingCategories(lower);
	if (keys.length) {
		const miles = Math.max(...keys.map((k) => POI_CATEGORY_BY_KEY.get(k)!.radiusMiles));
		const at = tail.toLowerCase().lastIndexOf(last);
		return {
			kind: 'category',
			categoryIds: keys,
			radiusMiles: pick(miles),
			start,
			end: at < 0 ? end : lead + at + last.length,
		};
	}

	// A brand that stands for a kind: "Whole Foods".
	const brand = workplace
		? undefined
		: BRANDS.find((b) => lower === b || lower.startsWith(`${b} `));
	if (brand) {
		const key = POI_BRANDS[brand];
		const word = brand.split(' ').pop()!;
		return {
			kind: 'category',
			name: brand,
			categoryIds: [key],
			radiusMiles: pick(POI_CATEGORY_BY_KEY.get(key)!.radiusMiles),
			start,
			end: lead + tail.toLowerCase().indexOf(word) + word.length,
		};
	}

	// A named place: up to " in ", "within", a comma, a number, or a known place name.
	if (!workplace && NOT_ANCHOR.test(tail)) return null;
	if (SCHOOL.test(tail.slice(0, Math.max(0, cut)) || tail)) return null;
	let region = tail.slice(0, tail.search(STOP));
	const lowerRegion = region.toLowerCase();
	for (const place of places.map((p) => p.toLowerCase().trim()).filter(Boolean)) {
		const at = ` ${lowerRegion} `.indexOf(` ${place} `);
		if (at >= 0 && at < region.length) region = region.slice(0, at);
	}
	region = region.trimEnd();
	const name = norm(region);
	if (name.length < 2 || SCHOOL.test(name)) return null;
	const key = trailingCategory(name);
	return {
		kind: 'anchor',
		name,
		categoryIds: key ? [key] : [],
		radiusMiles: pick(key && !workplace ? POI_CATEGORY_BY_KEY.get(key)!.radiusMiles : ANCHOR_MILES),
		start,
		end: lead + region.length,
	};
}

/**
 * Anchors whose name matches (every query word is a name word; exact name first), nearest to
 * `center` first when given. Rows come from the client anchor cache (one state).
 */
const nameKeys = new WeakMap<PoiRow[], string[]>();

export function findAnchors(
	rows: PoiRow[],
	name: string,
	center?: { lat: number; lng: number; km?: number },
	size = 5,
): PoiRow[] {
	// Normalized names once per pack (cached on the rows array), not per query.
	let keys = nameKeys.get(rows);
	if (!keys) nameKeys.set(rows, (keys = rows.map((r) => norm(r.name))));
	const want = norm(name);
	const words = want ? want.split(' ').map((w) => ` ${w} `) : []; // no name: nearest first
	const box = center ? boundsAround(center.lat, center.lng, center.km || 40) : null;
	const hits: { r: PoiRow; key: string; d: number }[] = [];
	rows.forEach((r, i) => {
		if (box) {
			const lat = Number(r.lat);
			const lng = Number(r.lng);
			if (lat < box[0] || lat > box[2] || lng < box[1] || lng > box[3]) return;
		}
		const have = ` ${keys![i]} `;
		if (words.every((w) => have.includes(w))) {
			hits.push({ r, key: keys![i], d: center ? geoDistance(center, r) : 0 });
		}
	});
	return hits
		.sort(
			(a, b) =>
				(want
					? Number(b.key === want) - Number(a.key === want) || a.key.length - b.key.length
					: 0) || a.d - b.d,
		)
		.slice(0, size)
		.map((h) => h.r);
}

/** Home search around a POI: the box of `miles` around it (`/property/search?ne&sw&zoom`). */
export function poiHref(p: { lat: string | number; lng: string | number }, miles: number): string {
	const lat = Number(p.lat);
	const lng = Number(p.lng);
	const [south, west, north, east] = boundsAround(lat, lng, miles * KM_PER_MILE);
	const zoom = Math.max(10, Math.min(16, Math.round(15 - Math.log2(Math.max(miles, 0.5)))));
	const q = mapCoordsQuery({ ne: { lat: north, lng: east }, sw: { lat: south, lng: west } }, zoom);
	return `/property/search?${new URLSearchParams(q)}`;
}

/** Chip label: "Near Google · 3 mi", "Near Gyms / Parks · 1 mi". */
export function poiLabel(q: PoiQuery): string {
	const what = q.name
		? titleCase(q.name)
		: q.categoryIds.map((k) => POI_CATEGORY_BY_KEY.get(k)!.name).join(' / ');
	return `Near ${what} · ${q.radiusMiles} mi`;
}
