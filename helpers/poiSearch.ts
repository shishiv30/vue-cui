import {
	POI_ANCHOR_ALIASES,
	POI_BRANDS,
	POI_CATEGORIES,
	POI_CATEGORY_BY_KEY,
	POI_EMPLOYERS,
} from './poiCategories';
import { boundsAround } from './schoolSearch';
import { meters } from './schoolDiff';
import type { PoiRow } from './poiSync';
import { mapCoordsQuery } from './url';
import { foldGeoText, geoDistance, titleCase } from './geo';
import { WORD_NUMBERS } from '../data/comps/geoCanvasVocab.js';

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
	/\b(?:near(?:by)?|close(?:r)? to|next to|walk(?:ing)?(?: distance)?(?: to| from| of)?|walkable to|commute to|(?:minutes?|mins?|hours?|drive|ride) (?:from|to|of))\s+/i;
const NEAR_ALL = new RegExp(NEAR.source, 'gi');
const WALK = /\bwalk(?:ing|able)?\b/i;
const WORK =
	/^(?:(?:my|our)\s+)?(?:work\s*place|work|office|job|employer|company)\b\s*(?:at|is|in)?\s*/i;
const ARTICLE = /^(?:the|a|an|some|good|great|nice|lots of|many)\s+/i;
const STOP =
	/\s+(?:in|within|around|at|for|with|under|over|and|or|that|which|so|but|like|from|on|to|i|we|my|our|want|wants|wanna|need|needs|looking|hoping|planning|would|will|sort|sorted)\b|,|;|\.|\s+\d|$/i;
const WITHIN = /\bwithin\s+(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)\b/i;
// "within 15 minutes", "under 45 minutes by transit", "an hour of", "a 30 minute drive".
const COUNT_WORDS = Object.keys(WORD_NUMBERS).join('|');
const TRAVEL = new RegExp(
	`\\b(?:(?:within|under|less than)\\s+)?(?:(?:a|an)\\s+)?(\\d+(?:\\.\\d+)?|an?|${COUNT_WORDS})\\s*[- ]?(minutes?|mins?|hours?|hrs?)\\b(?:\\s+(drive|driving|walk|walking|bike|biking|by (?:car|transit|train|bus|bike|foot)))?`,
	'i',
);
// Miles per minute by the mode word: walking ~3 mph, bike ~12, transit ~18, else driving ~30.
const SPEED: [RegExp, number][] = [
	[/walk|foot/, 0.05],
	[/bike/, 0.2],
	[/transit|train|bus/, 0.3],
	[/^/, 0.5],
];
/** Upper bound for a travel-time radius ("3 hours of LA"). */
const TRAVEL_MAX_MILES = 150;
export type Travel = { miles: number; start: number; end: number };
/** A travel time in the text as miles and its span ("30 minute drive" → 15), or null. */
export function travelMatch(text: string): Travel | null {
	const m = TRAVEL.exec(text);
	if (!m) return null;
	const word = m[1].toLowerCase();
	const n = /^an?$/.test(word) ? 1 : Number((WORD_NUMBERS as Record<string, string>)[word] ?? word);
	const minutes = /^h/i.test(m[2]) ? n * 60 : n;
	const speed = SPEED.find(([re]) => re.test((m[3] || '').toLowerCase()))![1];
	const miles = Math.min(TRAVEL_MAX_MILES, Math.max(1, Math.round(minutes * speed)));
	return { miles, start: m.index, end: m.index + m[0].length };
}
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

// "I work at Apple", "my wife works for Google", "my office is in Dell": the employer is the anchor.
const EMPLOYER =
	/\b(?:(?:i|we|he|she|they|(?:my|our)\s+[a-z]+)(?:'m| am| are| is)?\s+(?:work(?:s|ing)?|employed)|(?:my|our)\s+(?:work|office|job|workplace|work place|employer|company)\s+is)\s+(?:at|in|for|with|by)\s+/i;

// "I'm a nurse at Stanford hospital": a job title, then where.
// "relocating for a job at Amazon": a job, then where.
const JOB_AT = /\b(?:(?:i'm|i am|we're|we are)\s+an?\s+[a-z]+|job)\s+(?:at|with)\s+/i;
// "with coffee shops and restaurants": kinds of places the user wants around, no "near" word.
const WITH = /\bwith\s+/gi;

/**
 * The one POI the user cares most about when several are named ("near Google and a gym"):
 * the workplace, then a named place, then a kind of place by its displayOrder.
 */
export function parsePoiQuery(text: string, places: string[] = []): PoiQuery | null {
	const employer = text.match(EMPLOYER) || text.match(JOB_AT);
	const travel = travelMatch(text)?.miles ?? null;
	const work = employer && parseFrom(text, employer, true, places, travel);
	if (work) return work;
	const found = [...text.matchAll(NEAR_ALL)]
		.map((near) => parseFrom(text, near, false, places, travel))
		.filter((q): q is PoiQuery => !!q);
	const rank = (q: PoiQuery) =>
		q.kind === 'anchor'
			? 0
			: Math.min(...q.categoryIds.map((k) => POI_CATEGORY_BY_KEY.get(k)?.displayOrder ?? 99));
	const best = found.sort((a, b) => rank(a) - rank(b))[0];
	if (best) return best;
	// No "near": only spelled-out kinds count ("with coffee shops"), never a name ("with a pool").
	return (
		[...text.matchAll(WITH)]
			.map((w) => parseFrom(text, w, false, places, travel))
			.find((q) => q?.kind === 'category' && !q.name) || null
	);
}

function parseFrom(
	text: string,
	near: RegExpMatchArray,
	employer: boolean,
	places: string[],
	travel: number | null,
): PoiQuery | null {
	if (near.index === undefined) return null;
	const start = near.index;
	const from = near.index + near[0].length;
	const rawTail = text.slice(from);
	// Category chips end where the POI words end: " in <place>", "within", a comma or a number.
	const cut = rawTail.search(/\s+(?:in|within)\b|,|;|\.\s|\s+\d/i);
	const end = from + (cut < 0 ? rawTail.length : cut);
	const workplace = employer || WORK.test(rawTail);
	const tail = rawTail.replace(WORK, '').replace(ARTICLE, '');
	const lead = from + rawTail.length - tail.length;

	const within = text.match(WITHIN);
	const walk = WALK.test(near[0]) || WALK.test(text);
	// A travel time wins; else "within 2 miles", walking, a workplace, or the kind's own radius.
	const pick = (fallback: number) =>
		travel ??
		Math.min(
			MAX_MILES,
			within ? Number(within[1]) : walk ? WALK_MILES : workplace ? ANCHOR_MILES : fallback,
		);

	// "private schools like Harker", "grocery stores like 99 Ranch": the named example is the anchor.
	const like = workplace ? null : /\blike\s+/i.exec(tail);
	if (like) {
		const rest = tail.slice(like.index + like[0].length);
		const raw = rest.slice(0, Math.max(0, rest.search(STOP)) || rest.length).trimEnd();
		const name = norm(raw);
		if (name.length >= 2) {
			const kinds = leadingCategories(norm(tail.slice(0, like.index))).keys;
			return {
				kind: 'anchor',
				name,
				categoryIds: kinds,
				radiusMiles: pick(ANCHOR_MILES),
				start,
				end: lead + like.index + like[0].length + raw.length,
			};
		}
	}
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
	// "stanford hospital": a place word before a kind of place is part of the name.
	const named = trailingCategory(norm(region));
	for (const place of named ? [] : places.map((p) => p.toLowerCase().trim()).filter(Boolean)) {
		const at = ` ${lowerRegion} `.indexOf(` ${place} `);
		if (at >= 0 && at < region.length) region = region.slice(0, at);
	}
	// A place word that is the whole name's tail ("uc berkeley") stays part of the name.
	const kept = norm(region).length;
	if (kept > 0 && kept < 3) region = tail.slice(0, tail.search(STOP));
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

/** Normalized anchor name, nicknames expanded ("msft" → "microsoft"). */
export function anchorName(name: string): string {
	const want = norm(name);
	return POI_ANCHOR_ALIASES[want] || want;
}

// The brand itself: "Apple - Tantau 14", "Apple Inc.", "Apple Park" (not "Apple Valley Airport").
const BRAND_TAIL =
	/^\s*(?:[-–—|,:(]|inc\b|corp|co\b|company\b|llc\b|ltd\b|hq\b|headquarters\b|campus\b|park\b|technolog|systems\b|labs?\b|group\b|global\b|computer|motors\b|$)/i;

/** 0 exact name, 1 the brand itself, 2 starts with the name, 3 contains it. */
function nameRank(raw: string, key: string, want: string): number {
	if (key === want) return 0;
	if (!key.startsWith(`${want} `)) return 3;
	const at = foldGeoText(raw).toLowerCase().indexOf(want.split(' ').pop()!);
	const tail = at < 0 ? '' : raw.slice(at + want.split(' ').pop()!.length);
	return BRAND_TAIL.test(tail) ? 1 : 2;
}

/**
 * The employer's site nearest the user (`near`): among the brand's own rows (researched offices
 * first, else rows named like the best hit), the closest one; without `near`, the best hit (HQ).
 */
export function nearestAnchorSite<T extends PoiRow>(
	rows: T[],
	name: string,
	near?: { lat: number; lng: number },
): T | undefined {
	const top = findAnchors(rows, name, undefined, 300) as T[];
	if (!near || !top.length) return top[0];
	const want = anchorName(name);
	const curated = top.filter((r) => r.id.startsWith('curated:'));
	const own = curated.length
		? curated
		: top.filter((r) => norm(r.name) === want || norm(r.name).startsWith(`${want} `));
	return (own.length ? own : top).reduce((a, b) =>
		geoDistance(near, b) < geoDistance(near, a) ? b : a,
	);
}

/**
 * Anchors whose name matches (every query word is a name word; exact name first), nearest to
 * `center` first when given. Rows come from the client anchor cache (one state).
 */
const nameKeys = new WeakMap<PoiRow[], { list: string[]; set: Set<string> }>();

export function findAnchors(
	rows: PoiRow[],
	name: string,
	center?: { lat: number; lng: number; km?: number },
	size = 5,
): PoiRow[] {
	// Normalized names once per pack (cached on the rows array), not per query.
	let cached = nameKeys.get(rows);
	if (!cached) {
		const list = rows.map((r) => norm(r.name));
		nameKeys.set(rows, (cached = { list, set: new Set(list) }));
	}
	const keys = cached.list;
	// A nickname expands only when no row is named exactly that ("U of M" in MN stays itself).
	const typed = norm(name);
	const want =
		POI_ANCHOR_ALIASES[typed] && !cached.set.has(typed) ? POI_ANCHOR_ALIASES[typed] : typed;
	const words = want ? want.split(' ').map((w) => ` ${w} `) : []; // no name: nearest first
	const box = center ? boundsAround(center.lat, center.lng, center.km || 40) : null;
	const hits: { r: PoiRow; key: string; d: number }[] = [];
	rows.forEach((r, i) => {
		if (box) {
			const lat = Number(r.lat);
			const lng = Number(r.lng);
			if (lat < box[0] || lat > box[2] || lng < box[1] || lng > box[3]) return;
		}
		const have = ` ${keys[i]} `;
		if (words.every((w) => have.includes(w))) {
			hits.push({ r, key: keys[i], d: center ? geoDistance(center, r) : 0 });
		}
	});
	const rank = new Map(hits.map((h) => [h, want ? nameRank(h.r.name, h.key, want) : 0]));
	// No center: among equal-rank names the brand's main site wins, the one with most of its rows
	// within ~15 km ("Google" → Mountain View, not a sales office).
	const crowd = new Map<(typeof hits)[number], number>();
	if (want && !center) {
		const best = Math.min(...rank.values());
		const top = hits.filter((h) => rank.get(h) === best).slice(0, 800);
		for (const h of top) {
			const lat = Number(h.r.lat);
			const lng = Number(h.r.lng);
			crowd.set(
				h,
				top.filter(
					(o) => Math.abs(Number(o.r.lat) - lat) < 0.15 && Math.abs(Number(o.r.lng) - lng) < 0.18,
				).length,
			);
		}
	}
	// A popular employer with no place typed: its HQ city, then its state (rows with a `state`).
	const hqAt = !center && POI_EMPLOYERS[want]?.toLowerCase();
	const hq = (r: PoiRow & { state?: string }) =>
		!hqAt || !r.state
			? 0
			: `${r.city} ${r.state}`.toLowerCase() === hqAt
				? 2
				: hqAt.endsWith(` ${r.state.toLowerCase()}`)
					? 1
					: 0;
	// Order of a hit (lower first). HQ city beats the exact name elsewhere ("Walmart
	// Transportation" in Bentonville wins), a researched office (`curated:` id,
	// data/poi-curated) beats any other row of the same place, and a name that only contains the
	// employer never wins.
	const order = (h: (typeof hits)[number]) => {
		const r = rank.get(h)!;
		const curated = h.r.id.startsWith('curated:');
		if (r === 3) return 13;
		const at = hq(h.r);
		if (!at && r === 2 && !curated) return 12;
		return (at ? (2 - at) * 2 : 4) + (curated ? 0 : 1) + (r ? 0.5 : 0);
	};
	return hits
		.sort(
			(a, b) =>
				order(a) - order(b) ||
				(crowd.get(b) || 0) - (crowd.get(a) || 0) ||
				(want ? a.key.length - b.key.length : 0) ||
				a.d - b.d,
		)
		.slice(0, size)
		.map((h) => h.r);
}

/** Home search around a POI: the box of `miles` around it (`/property/search?ne&sw&zoom`). */
export function poiHref(
	p: { id?: string; lat: string | number; lng: string | number },
	miles: number,
): string {
	const lat = Number(p.lat);
	const lng = Number(p.lng);
	const [south, west, north, east] = boundsAround(lat, lng, miles * KM_PER_MILE);
	const zoom = Math.max(6, Math.min(16, Math.round(15 - Math.log2(Math.max(miles, 0.5)))));
	const q = mapCoordsQuery({ ne: { lat: north, lng: east }, sw: { lat: south, lng: west } }, zoom);
	// `poi[]`: the search page pins the POI and names it in the heading
	return `/property/search?${new URLSearchParams({ ...q, ...(p.id && { 'poi[]': p.id }) })}`;
}

/** Chip label: "Near Google · 3 mi", "Near Gyms / Parks · 1 mi". */
export function poiLabel(q: PoiQuery): string {
	const what = q.name
		? titleCase(q.name)
		: q.categoryIds.map((k) => POI_CATEGORY_BY_KEY.get(k)!.name).join(' / ');
	return `Near ${what} · ${q.radiusMiles} mi`;
}

/**
 * Rows of the kinds `keys` (helpers/poiCategories.ts types) in the box of `miles` around
 * `center`, nearest first. Rows come from the client anchor cache (one state).
 */
export function findByCategory(
	rows: PoiRow[],
	keys: string[],
	center: { lat: number; lng: number },
	miles: number,
	size = 5,
): PoiRow[] {
	const types = new Set(keys.flatMap((k) => POI_CATEGORY_BY_KEY.get(k)?.types || []));
	const [south, west, north, east] = boundsAround(center.lat, center.lng, miles * KM_PER_MILE);
	return rows
		.filter((r) => {
			if (!types.has(r.category)) return false;
			const [lat, lng] = [Number(r.lat), Number(r.lng)];
			return lat >= south && lat <= north && lng >= west && lng <= east;
		})
		.sort((a, b) => geoDistance(center, a) - geoDistance(center, b))
		.slice(0, size);
}

/** Midpoint of two places and a radius that reaches about a quarter of the way to each (≥ 3 mi). */
export function midpointOf(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
	const miles = meters(a as any, b as any) / 1000 / KM_PER_MILE;
	return {
		lat: (Number(a.lat) + Number(b.lat)) / 2,
		lng: (Number(a.lng) + Number(b.lng)) / 2,
		miles: Math.max(3, Math.round(miles / 4)),
	};
}
