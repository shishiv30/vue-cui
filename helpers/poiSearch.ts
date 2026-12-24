import {
	POI_ANCHOR_ALIASES,
	POI_BRANDS,
	POI_CATEGORIES,
	POI_CATEGORY_BY_KEY,
	POI_EMPLOYERS,
} from './poiCategories';
import { editDistance } from './editDistance';
import { boundsAround } from './schoolSearch';
import type { PoiRow } from './poiSync';
import { PROPERTY_FIELDS } from './filter';
import { parseFilter } from './filterFormat';
import { buildLink } from './searchLink';
import {
	KM_PER_MILE,
	foldGeoText,
	geoDistance,
	milesBetween,
	titleCase,
	toAddressGeo,
} from './geo';
import { WORD_NUMBERS, TRAVEL_CUES } from '../data/comps/geoCanvasVocab.js';
import { proximityHits, type ProxHit } from './geoCanvas/proximity';
import { alt } from './geoCanvas/regex';
import { STOP } from './geoCanvas/spans';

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
	/** An employer ("I work at Apple"): the search is near the user's closest site. */
	workplace?: boolean;
	/** Span of "near …" in the text, for the chip. */
	start: number;
	end: number;
};

const ANCHOR_MILES = 3;
const WALK_MILES = 1;
const MAX_MILES = 10;

const WALK = /\bwalk(?:ing|able)?\b/i;
const ARTICLE = /^(?:the|a|an|some|good|great|nice|lots of|many)\s+/i;
const WITHIN = /\bwithin\s+(\d+(?:\.\d+)?)\s*(?:mi|mile|miles)\b/i;
const TRAVEL_MODES = TRAVEL_CUES.modes.flatMap((m) => m.words);
// "within 15 minutes", "under 45 minutes by transit", "an hour of", "a 30 minute drive".
const TRAVEL = new RegExp(
	`\\b(?:(?:${alt(TRAVEL_CUES.lead)})\\s+)?(?:(?:a|an)\\s+)?(\\d+(?:\\.\\d+)?|an?|${alt(Object.keys(WORD_NUMBERS))})\\s*[- ]?(${alt(TRAVEL_CUES.units)})\\b(?:\\s+(${alt(TRAVEL_MODES)}))?`,
	'i',
);
const TRAVEL_MAX_MILES = TRAVEL_CUES.maxMiles;
export type Travel = { miles: number; start: number; end: number };
/** A travel time in the text as miles and its span ("30 minute drive" → 15), or null. */
export function travelMatch(text: string): Travel | null {
	const m = TRAVEL.exec(text);
	if (!m) return null;
	const word = m[1].toLowerCase();
	const n = /^an?$/.test(word) ? 1 : Number((WORD_NUMBERS as Record<string, string>)[word] ?? word);
	const minutes = /^h/i.test(m[2]) ? n * 60 : n;
	const mode = (m[3] || '').toLowerCase().replace(/\s+/g, ' ');
	const speed =
		TRAVEL_CUES.modes.find((t) => t.words.includes(mode))?.milesPerMinute ??
		TRAVEL_CUES.defaultMilesPerMinute;
	const miles = Math.min(TRAVEL_MAX_MILES, Math.max(1, Math.round(minutes * speed)));
	return { miles, start: m.index, end: m.index + m[0].length };
}
/** "apple office", "google hq": a site word after a brand name is not part of the name. */
const SITE_WORD = / (?:offices?|ofices?|ofis|hq|headquarters|campus)$/;
const SCHOOL = /\b(?:schools?|elementary|middle|high school|preschool|pre-?k|kindergarten)\b/i;
// Words after "near" that are not a named place.
const NOT_ANCHOR =
	/^(?:of|my|our|there|it|this|that|downtown|uptown|midtown|city|center|centre|town|family|friends|home|work|office|job|the city|where|good|great|nice|best|top|cheap|new|\$)\b/i;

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

/** A one-word category with a typo ("hospitial" → hospital); long words only, one edit. */
function typoWord(word: string) {
	if (word.length < 6) return undefined;
	const hit = WORDS.find(({ w }) => !w.includes(' ') && editDistance(word, w, 1) === 1);
	return hit && { ...hit, w: word };
}

/** Category keys spelled out at the start of `text` ("coffee shops and parks"), in order. */
function leadingCategories(text: string): { keys: string[]; last: string } {
	const keys: string[] = [];
	let last = '';
	let rest = text;
	for (;;) {
		rest = rest.replace(ARTICLE, '');
		const hit =
			WORDS.find(({ w }) => rest === w || rest.startsWith(`${w} `)) || typoWord(rest.split(' ')[0]);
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

// "with coffee shops and restaurants": kinds of places the user wants around, no "near" word.
const WITH = /\bwith\s+/gi;

/**
 * The one POI the user cares most about when several are named ("near Google and a gym"):
 * the workplace, then a named place, then a kind of place by its displayOrder.
 */
// "Apple office nearby houses": the brand site comes before the cue. Only at the start.
const SITE_FIRST =
	/^\s*(?!(?:my|our|your|his|her|their|an?|the|post|home|any|find|show)\s)([a-z0-9&'.-]+)\s+(?:office|hq|headquarters|campus)\s+(?:nearby|near by|close by)\b(?=\s*(?:houses?|homes?)?\s*$)/i;

export function parsePoiQuery(
	text: string,
	places: string[] = [],
	hits: ProxHit[] = proximityHits(text, text.toLowerCase().replace(/['’]/g, ' '), () => 1),
): PoiQuery | null {
	const travel = travelMatch(text)?.miles ?? null;
	// A negated cue ("not near a bar") asks for nothing.
	const live = hits.filter((h) => !h.neg);
	const parse = (h: ProxHit) =>
		parseFrom(text, h.cue[0], h.target[0], h.kind === 'work', places, travel);
	// "around" and "by" take a kind of place ("by the beach"), never a bare name ("by price").
	const work = live
		.filter((h) => h.kind === 'work')
		.map(parse)
		.find((q) => q);
	if (work) return work;
	const site = SITE_FIRST.exec(text);
	if (site)
		return {
			kind: 'anchor',
			name: norm(site[1]),
			categoryIds: [],
			radiusMiles: travel ?? ANCHOR_MILES,
			start: 0,
			end: site[0].length,
		};
	const found = live
		.filter((h) => h.kind === 'poi')
		.map((h) => [h, parse(h)] as const)
		.filter((x): x is [ProxHit, PoiQuery] => !!x[1] && !(x[0].weak && x[1].kind === 'anchor'))
		.map(([, q]) => q);
	const rank = (q: PoiQuery) =>
		q.kind === 'anchor'
			? 0
			: Math.min(...q.categoryIds.map((k) => POI_CATEGORY_BY_KEY.get(k)?.displayOrder ?? 99));
	const best = found.sort((a, b) => rank(a) - rank(b))[0];
	if (best) return best;
	// No "near": only spelled-out kinds count ("with coffee shops"), never a name ("with a pool").
	return (
		[...text.matchAll(WITH)]
			.map((w) => parseFrom(text, w.index!, w.index! + w[0].length, false, places, travel))
			.find((q) => q?.kind === 'category' && !q.name) || null
	);
}

function parseFrom(
	text: string,
	start: number,
	from: number,
	employer: boolean,
	places: string[],
	travel: number | null,
): PoiQuery | null {
	const rawTail = text.slice(from);
	// Category chips end where the POI words end: " in <place>", "within", a comma or a number.
	const cut = rawTail.search(/\s+(?:in|within)\b|,|;|\.\s|\s+\d/i);
	const end = from + (cut < 0 ? rawTail.length : cut);
	const workplace = employer;
	const tail = rawTail.replace(ARTICLE, '');
	const lead = from + rawTail.length - tail.length;

	const within = text.match(WITHIN);
	const walk = WALK.test(text.slice(start, from)) || WALK.test(text);
	// A travel time wins; else "within 2 miles", walking, a workplace, or the kind's own radius.
	const radiusMiles = (fallback: number) =>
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
				radiusMiles: radiusMiles(ANCHOR_MILES),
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
			radiusMiles: radiusMiles(miles),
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
			radiusMiles: radiusMiles(POI_CATEGORY_BY_KEY.get(key)!.radiusMiles),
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
	// "apple office", "google hq": the site word is not part of the brand name, so the nearest
	// site of the brand wins (not the one row named "Apple - Boston Office").
	const name = norm(region).replace(SITE_WORD, '');
	if (name.length < 2 || SCHOOL.test(name)) return null;
	const key = trailingCategory(name);
	return {
		kind: 'anchor',
		name,
		categoryIds: key ? [key] : [],
		radiusMiles: radiusMiles(
			key && !workplace ? POI_CATEGORY_BY_KEY.get(key)!.radiusMiles : ANCHOR_MILES,
		),
		...(workplace ? { workplace } : {}),
		start,
		end: lead + region.length,
	};
}

const LEGAL_TAIL = /(?: (?:inc|incorporated|corp|corporation|company|co|llc|ltd))+$/;

/** "apple inc" → "apple": a legal ending is dropped only when the rest is a known employer. */
function bareName(name: string): string {
	const typed = norm(name);
	if (POI_ANCHOR_ALIASES[typed]) return typed;
	const bare = typed.replace(LEGAL_TAIL, '');
	return POI_EMPLOYERS[bare] || POI_ANCHOR_ALIASES[bare] ? bare : typed;
}

/** Normalized anchor name, nicknames expanded ("msft" → "microsoft"). */
export function anchorName(name: string): string {
	const want = bareName(name);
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
 * No researched office within LOCAL_KM: a row named exactly like the brand there wins ("Ebay" in
 * Austin, not the HQ in San Jose).
 */
const LOCAL_KM = 80;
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
	const nearest = (list: T[]) =>
		list.reduce((a, b) => (geoDistance(near, b) < geoDistance(near, a) ? b : a));
	const best = nearest(own.length ? own : top);
	const box = boundsAround(near.lat, near.lng, LOCAL_KM);
	const isLocal = (r: T) =>
		Number(r.lat) >= box[0] &&
		Number(r.lat) <= box[2] &&
		Number(r.lng) >= box[1] &&
		Number(r.lng) <= box[3];
	if (isLocal(best)) return best;
	const local = top.filter((r) => norm(r.name) === want && isLocal(r));
	return local.length ? nearest(local) : best;
}

/**
 * Anchors whose name matches (every query word is a name word; exact name first), nearest to
 * `center` first when given. Rows come from the client anchor cache (one state).
 */
const nameKeys = new WeakMap<
	PoiRow[],
	{ list: string[]; set: Set<string>; aka: Map<string, Set<number>> }
>();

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
		// Sidecar aliases (`aka`, data/poi-enrich): an exact alias counts as the exact name.
		const aka = new Map<string, Set<number>>();
		rows.forEach((r, i) =>
			(r.aka || '').split('|').forEach((a) => {
				const k = norm(a);
				if (k) (aka.get(k) || aka.set(k, new Set()).get(k)!).add(i);
			}),
		);
		nameKeys.set(rows, (cached = { list, set: new Set(list), aka }));
	}
	const keys = cached.list;
	// A nickname expands only when no row is named exactly that ("U of M" in MN stays itself).
	const typed = bareName(name);
	const want =
		POI_ANCHOR_ALIASES[typed] && !cached.set.has(typed) && !cached.aka.has(typed)
			? POI_ANCHOR_ALIASES[typed]
			: typed;
	const akaHit = cached.aka.get(want);
	const words = want ? want.split(' ').map((w) => ` ${w} `) : []; // no name: nearest first
	const box = center ? boundsAround(center.lat, center.lng, center.km || 40) : null;
	const hits: { r: PoiRow; key: string; d: number; aka?: boolean }[] = [];
	rows.forEach((r, i) => {
		if (box) {
			const lat = Number(r.lat);
			const lng = Number(r.lng);
			if (lat < box[0] || lat > box[2] || lng < box[1] || lng > box[3]) return;
		}
		const have = ` ${keys[i]} `;
		if (akaHit?.has(i) || words.every((w) => have.includes(w))) {
			hits.push({ r, key: keys[i], d: center ? geoDistance(center, r) : 0, aka: akaHit?.has(i) });
		}
	});
	// An alias ranks like the brand itself: below a row named exactly that.
	const rank = new Map(
		hits.map((h) => {
			const r = want ? nameRank(h.r.name, h.key, want) : 0;
			return [h, h.aka ? Math.min(1, r) : r];
		}),
	);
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

/**
 * Anchor picks in order: a researched office first (`curated:` id, data/poi-curated, our own
 * preorder), then the name match ("Apple - Austin campus" before "Apple Wellness Center"), then
 * nearest `from`. No `name`: by distance only. No `from`: distance does not count.
 */
export function nearestFirst<
	T extends { id?: string; name?: string; lat: string | number; lng: string | number },
>(rows: T[], from?: { lat: number; lng: number } | null, name?: string): T[] {
	const want = name ? anchorName(name) : '';
	const key = (r: T) => [
		want && r.id?.startsWith('curated:') ? 0 : 1,
		want ? nameRank(r.name || '', norm(r.name || ''), want) : 0,
		from ? geoDistance(from, { lat: Number(r.lat), lng: Number(r.lng) }) : 0,
	];
	const keys = new Map(rows.map((r) => [r, key(r)]));
	return [...rows].sort((a, b) => {
		const [x, y] = [keys.get(a)!, keys.get(b)!];
		return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
	});
}

/**
 * Where POI distances are measured from. A typed place: its own center, never the user. A typed
 * state has no useful center: the user when in that state, else null (ask for a city). No typed
 * place: the user's point, else their city, else the place found for the query.
 */
export function poiCenter(
	geo: { type: string; state: string; lat: number; lng: number },
	isTyped: boolean,
	userGeo: { state: string; lat: number; lng: number } | null,
	userPoint: { lat: number; lng: number } | null,
): { lat: number; lng: number } | null {
	const user = userPoint || userGeo;
	if (!isTyped) return user || geo;
	if (geo.type !== 'state') return geo;
	return userGeo?.state === geo.state ? user : null;
}

/**
 * Home search around a POI: the box of `miles` around it (`/property/search?ne&sw&zoom`), with the
 * listing filters of the query (`filterQuery`, a query string; a status goes into the path).
 */
export function poiHref(
	p: { id?: string; lat: string | number; lng: string | number },
	miles: number,
	filterQuery = '',
): string {
	const lat = Number(p.lat);
	const lng = Number(p.lng);
	const [south, west, north, east] = boundsAround(lat, lng, miles * KM_PER_MILE);
	const zoom = Math.max(6, Math.min(16, Math.round(15 - Math.log2(Math.max(miles, 0.5)))));
	const filter = parseFilter(PROPERTY_FIELDS, filterQuery);
	// `poi[]`: the search page pins the POI and names it in the heading
	if (p.id) filter.poi = [p.id];
	const box = { ne: { lat: north, lng: east }, sw: { lat: south, lng: west }, zoom };
	return buildLink({ type: 'property', roam: true, box, filter });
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
	const miles = milesBetween(a, b);
	return {
		lat: (Number(a.lat) + Number(b.lat)) / 2,
		lng: (Number(a.lng) + Number(b.lng)) / 2,
		miles: Math.max(3, Math.round(miles / 4)),
	};
}

/**
 * POI or workplace row → geo (`toAddressGeo`). `Near …` is a neighbor's street, not this place's;
 * pack rows carry no address. State pack rows have no `state` column: pass the pack's state.
 */
export function poiAddressGeo(row: Partial<PoiRow> & { state?: string }, state = row.state) {
	const street = row.address?.startsWith('Near ') ? '' : row.address;
	return toAddressGeo({ ...row, state, street });
}
