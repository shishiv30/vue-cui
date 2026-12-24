import { WORD_CODES as GEO_WORD_CODES } from '../data/comps/geoAliases.js';
/**
 * Geo pack + offline search, shared by the server (builds packs) and the client (searches them).
 * A pack is one state's geos as compact rows; the client keeps every pack in IndexedDB.
 * Docs: docs/geo-data.md (Client geo cache).
 */
import { foldGeoText, geoDistance, stateDict } from './geo.js';

/** Bump when the row shape changes: clients drop their cache on mismatch. */
export const GEO_PACK_FORMAT = 3;
export const GEO_TYPES = ['state', 'county', 'city', 'zipcode', 'neighborhood'] as const;
export type GeoType = (typeof GEO_TYPES)[number];

/**
 * [typeIndex, name, path, lat, lng, population, parent]
 * parent: county of a city, city of a zip/neighborhood.
 */
export type GeoRow = [number, string, string, number, number, number, string];

export type GeoItem = {
	type: GeoType;
	name: string;
	state: string;
	path: string;
	lat: number;
	lng: number;
	population: number;
	parent: string;
	words: string[];
};

const NAME_KEY: Record<GeoType, string> = {
	state: 'name',
	county: 'county',
	city: 'city',
	zipcode: 'zipcode',
	neighborhood: 'neighborhood',
};
const PARENT_KEY: Partial<Record<GeoType, string>> = {
	city: 'county',
	zipcode: 'city',
	neighborhood: 'city',
};
/** Words that never mean a place, even when they prefix-match one ("homes" → Homestead). */
const NOISE = new Set(
	'for sale rent rental homes home house houses condo condos apartment apartments near in at the of buy cheap new listing listings real estate'.split(
		' ',
	),
);
const EXPAND: Record<string, string> = { st: 'saint', ft: 'fort', mt: 'mount' };
// Multi-word state names ("new york") are found in the whole text; regexes built once.
const MULTI_WORD_STATES = Object.entries(stateDict)
	.map(([code, name]) => [code.toLowerCase(), normalizeGeoText(String(name))] as const)
	.filter(([, name]) => name.includes(' '))
	.map(([code, name]) => [code, new RegExp(`\\b${name}\\b`)] as const);

export function normalizeGeoText(text: string): string {
	return foldGeoText(text)
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9,]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function nameWords(name: string): string[] {
	return normalizeGeoText(name)
		.replace(/,/g, ' ')
		.split(' ')
		.filter(Boolean)
		.map((w) => EXPAND[w] || w);
}

/** Server: group the loaded geo data (data/index.js) into one row list per state. */
export function buildGeoPacks(data: Record<string, any[]>): Record<string, GeoRow[]> {
	const packs: Record<string, GeoRow[]> = {};
	GEO_TYPES.forEach((type, index) => {
		for (const item of data[type] || []) {
			if (!item.state || !item.path) continue;
			const row: GeoRow = [
				index,
				String(item.name || item[NAME_KEY[type]] || item.input || ''),
				item.path,
				Number(item.lat) || 0,
				Number(item.lng) || 0,
				Number(item.population) || 0,
				String(item[PARENT_KEY[type] || ''] || ''),
			];
			(packs[item.state] ||= []).push(row);
		}
	});
	return packs;
}

/** Client: rows of one state → searchable items (words precomputed once). */
export function unpackGeoRows(state: string, rows: GeoRow[]): GeoItem[] {
	return rows.map(([index, name, path, lat, lng, population, parent]) => {
		const type = GEO_TYPES[index];
		const words = nameWords(name);
		if (type === 'state') words.push(state.toLowerCase());
		return { type, name, state, path, lat, lng, population, parent, words };
	});
}

const isStateCode = (code: string) => code.toUpperCase() in stateDict;

type Query = { words: string[]; partial: string; zip: string; state: string };

/** Split noisy input into place words, a zip prefix and a state hint (a boost, never a filter). */
export function parseGeoQuery(text: string): Query {
	let norm = normalizeGeoText(text);
	let state = '';
	for (const [code, pattern] of MULTI_WORD_STATES) {
		if (pattern.test(norm)) {
			state = code;
			break;
		}
	}
	const parts = norm.split(/\s*,\s*|\s+/).filter(Boolean);
	const commaAt = norm.lastIndexOf(',');
	const afterCommaText = commaAt >= 0 ? norm.slice(commaAt + 1).trim() : '';
	let zip = '';
	const words: string[] = [];
	parts.forEach((part, i) => {
		if (/^\d{3,5}$/.test(part)) {
			zip = part;
			return;
		}
		if (/\d/.test(part) || NOISE.has(part)) return;
		const afterComma = !!afterCommaText && afterCommaText.startsWith(part);
		if (part.length === 2 && afterComma && isStateCode(part)) state ||= part;
		const next = parts[i + 1];
		words.push(EXPAND[part] && next ? EXPAND[part] : part);
	});
	// A 2-letter code is a state only as the last place word (numbers and noise may follow).
	// After other place words it is only a state, not a word ("san jose ca" must not match "Ca-rlos").
	const last = words[words.length - 1];
	if (last && last.length === 2 && isStateCode(last)) {
		state ||= last;
		if (words.length > 1) words.pop();
	}
	const partial = /\s$/.test(text) ? '' : words[words.length - 1] || '';
	return { words, partial, zip, state };
}

export type GeoIndex = {
	/** All items, biggest population first. Every list below keeps this order. */
	items: GeoItem[];
	byType: Map<GeoType, GeoItem[]>;
	/** `TX|city` → the state's cities. */
	byStateType: Map<string, GeoItem[]>;
	/** `TX|county|Travis County` → its cities; `TX|city|Austin` → its zips and neighborhoods. */
	children: Map<string, GeoItem[]>;
	/** `TX|city|Austin` → the biggest geo with that name. */
	byKey: Map<string, GeoItem>;
	/** Exact zip `78717` → the zip. */
	byZip: Map<string, GeoItem>;
	/** Normalized full name (`san luis obispo`, `travis county`, `travis`, `tx`) → geos, biggest first. */
	byName: Map<string, GeoItem[]>;
	/** Every name word (3+ letters) → the biggest population carrying it (typo correction). */
	vocab: Map<string, number>;
};
export type GeoResult = GeoItem & { suggested?: boolean };

const geoKey = (state: string, type: GeoType, name: string) => `${state}|${type}|${name}`;

function pushTo<K>(map: Map<K, GeoItem[]>, key: K, item: GeoItem) {
	const list = map.get(key);
	if (list) list.push(item);
	else map.set(key, [item]);
}

/** Sort once by population; every derived list is filled in that order, so queries never sort. */
export function buildGeoIndex(items: GeoItem[]): GeoIndex {
	const sorted = [...items].sort((a, b) => b.population - a.population);
	const index: GeoIndex = {
		items: sorted,
		byType: new Map(),
		byStateType: new Map(),
		children: new Map(),
		byKey: new Map(),
		byZip: new Map(),
		byName: new Map(),
		vocab: new Map(),
	};
	for (const item of sorted) {
		const name = nameWords(item.name).join(' ');
		pushTo(index.byName, name, item);
		// A county answers only to "<name> county" ("coffee shop" is no Coffee County).
		if (item.type === 'state') pushTo(index.byName, item.state.toLowerCase(), item);
		// "new york city", "kansas city" already ends so; others also answer to "<name> city".
		if (item.type === 'city' && !name.endsWith(' city')) pushTo(index.byName, `${name} city`, item);
		for (const word of item.words) {
			if (word.length >= 3 && !/\d/.test(word) && !index.vocab.has(word))
				index.vocab.set(word, item.population);
		}
		pushTo(index.byType, item.type, item);
		pushTo(index.byStateType, `${item.state}|${item.type}`, item);
		const key = geoKey(item.state, item.type, item.name);
		if (!index.byKey.has(key)) index.byKey.set(key, item);
		if (item.type === 'zipcode') index.byZip.set(item.name, item);
		if (item.parent) {
			const parentType = PARENT_KEY[item.type] as GeoType;
			pushTo(index.children, geoKey(item.state, parentType, item.parent), item);
		}
	}
	return index;
}

const searchGeosByState = (index: GeoIndex, state: string, type: GeoType) =>
	index.byStateType.get(`${state}|${type}`) || [];
const searchChildrenByParent = (
	index: GeoIndex,
	state: string,
	parentType: GeoType,
	name: string,
) => index.children.get(geoKey(state, parentType, name)) || [];

/** Items to fill a type group from, closest relation first (see docs/geo-data.md, Prefill). */
function searchRelatedGeosByGeo(index: GeoIndex, anchor: GeoItem, type: GeoType): GeoItem[] {
	const { state } = anchor;
	if (anchor.type === 'state') return searchGeosByState(index, state, type);
	const city =
		anchor.type === 'city'
			? anchor
			: anchor.type === 'county'
				? null
				: index.byKey.get(geoKey(state, 'city', anchor.parent));
	const county =
		anchor.type === 'county'
			? anchor
			: city && index.byKey.get(geoKey(state, 'county', city.parent));
	if (type === 'county') return county ? [county] : [];
	if (type === 'city') {
		if (anchor.type === 'county')
			return searchChildrenByParent(index, state, 'county', anchor.name);
		return city ? [city] : [];
	}
	// zipcode / neighborhood: of the city, or of every city in the county (state list keeps population order)
	if (city)
		return searchChildrenByParent(index, state, 'city', city.name).filter((i) => i.type === type);
	const countyCities = new Set(
		searchChildrenByParent(index, state, 'county', anchor.name).map((c) => c.name),
	);
	return searchGeosByState(index, state, type).filter((i) => countyCities.has(i.parent));
}

/** The `count` geos of a type closest to the anchor (any state). */
function searchNearestGeosByGeo(
	index: GeoIndex,
	anchor: GeoItem,
	type: GeoType,
	count: number,
	state?: string,
): GeoItem[] {
	const best: { item: GeoItem; d: number }[] = [];
	for (const item of index.byType.get(type) || []) {
		if (state && item.state !== state) continue;
		const d = geoDistance(anchor, item);
		if (best.length === count && d >= best[count - 1].d) continue;
		let at = best.length;
		while (at > 0 && best[at - 1].d > d) at--;
		best.splice(at, 0, { item, d });
		if (best.length > count) best.pop();
	}
	return best.map((b) => b.item);
}

/** Nearest geo of each type to a point (user location). Null when no city is within ~1°. */
export type NearestGeo = {
	state: string;
	city: GeoItem;
	county?: GeoItem;
	zipcode?: GeoItem;
	neighborhood?: GeoItem;
};
const NEAREST_MAX = 1; // degrees (~111 km): farther than this is off our map

export function searchNearestGeoByPoint(
	index: GeoIndex,
	lat: number,
	lng: number,
	/** Only geos of this state (the point's state, when a boundary told it). */
	state?: string,
): NearestGeo | null {
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
	const at = { lat, lng } as GeoItem;
	const one = (type: GeoType) => searchNearestGeosByGeo(index, at, type, 1, state)[0];
	const city = one('city');
	if (!city || geoDistance(at, city) > NEAREST_MAX) return null;
	return {
		state: city.state,
		city,
		county: one('county'),
		zipcode: one('zipcode'),
		neighborhood: one('neighborhood'),
	};
}

/** Fill each group to `size`: direct matches, then related to the anchor, then nearest. */
function prefillGroups(
	index: GeoIndex,
	anchor: GeoItem,
	top: Map<GeoType, GeoResult[]>,
	size: number,
) {
	const fill = (type: GeoType, items: GeoItem[]) => {
		const list = top.get(type)!;
		const seen = new Set(list.map((i) => i.path));
		seen.add(anchor.path);
		for (const item of items) {
			if (list.length >= size) break;
			if (seen.has(item.path)) continue;
			seen.add(item.path);
			list.push({ ...item, suggested: true });
		}
	};
	for (const type of GEO_TYPES) {
		if (type === 'state') continue;
		fill(type, searchRelatedGeosByGeo(index, anchor, type));
		if (top.get(type)!.length < size)
			fill(type, searchNearestGeosByGeo(index, anchor, type, size * 2));
	}
	// State row: no filler. The anchor's state first, then the states the other rows show, in order.
	const stateCodes = [
		anchor.state,
		...GEO_TYPES.flatMap((type) => top.get(type)!.map((i) => i.state)),
	];
	fill(
		'state',
		stateCodes.flatMap((code) => searchGeosByState(index, code, 'state').slice(0, 1)),
	);
}

type Scored = { item: GeoItem; score: number; hits: number };

/**
 * Score every item (noise words match nothing), keep the top `size` per type, then prefill every
 * type group from the best match (the anchor). Returns all types when anything matched.
 */
function searchScoredGeosByText(index: GeoIndex, text: string, size: number) {
	const query = parseGeoQuery(text);
	if (!query.words.length && !query.zip) return null;
	// An exact zip knows its own state; it beats a typed state ("78717 ca" → TX).
	const exactZip = query.zip.length === 5 ? index.byZip.get(query.zip) : undefined;
	if (exactZip) {
		query.state = exactZip.state.toLowerCase();
		// A typed state code is then just a (wrong or redundant) hint: drop it as a word too.
		query.words = query.words.filter((w) => !(w.length === 2 && isStateCode(w)));
		if (!query.words.includes(query.partial)) query.partial = '';
	}
	// Top `size` per type, kept while scoring (no sort of every hit). Items come biggest first,
	// so on equal score the bigger place stays ahead.
	const top = new Map<GeoType, Scored[]>(GEO_TYPES.map((t) => [t, []]));
	const typedState = query.state.toUpperCase(); // '' when none
	const inTypedState = (item: GeoItem) => !!typedState && item.state === typedState;
	let anchor: (Scored & { typed: boolean }) | null = null;
	for (const item of index.items) {
		let hits = 0;
		let score = 0;
		if (query.zip && item.type === 'zipcode' && item.name.startsWith(query.zip)) {
			hits++;
			score += item.name === query.zip ? 40 : 20;
		}
		let covered = 0;
		for (const word of query.words) {
			const exact = item.words.includes(word);
			let prefix = false;
			if (!exact && word === query.partial && word.length >= 2) {
				for (const w of item.words) if ((prefix = w.startsWith(word))) break;
			}
			if (exact || prefix) {
				hits++;
				covered++;
				score += exact ? 10 : 6;
			}
		}
		if (!hits) continue;
		if (covered) score += (10 * covered) / item.words.length;
		const typed = inTypedState(item);
		if (typed) score += 5;
		// A neighborhood carries its whole city's population, so it gets no size boost.
		if (item.type !== 'neighborhood') score += Math.log10(item.population + 1);
		const total = score + hits * 100;
		// A match in the typed state always beats one elsewhere ("clara fl": Santa Clara FL over Clara MS).
		const better = !anchor || (typed === anchor.typed ? total > anchor.score : typed);
		if (better) anchor = { item, score: total, hits, typed };
		const list = top.get(item.type)!;
		if (list.length === size && total <= list[size - 1].score) continue;
		let at = list.length;
		while (at > 0 && list[at - 1].score < total) at--;
		list.splice(at, 0, { item, score: total, hits });
		if (list.length > size) list.pop();
	}
	if (!anchor) return null;
	return { anchor: anchor as Scored & { typed: boolean }, top, inTypedState };
}

/** The best match for a text (the anchor every search group is filled from), or null. */
export function searchGeoByText(index: GeoIndex, text: string): GeoItem | null {
	return searchScoredGeosByText(index, text, 1)?.anchor.item ?? null;
}

/** A geo's county and state (city → county → state; zip / neighborhood → city → …), nearest first. */
export function searchParentsByGeo(index: GeoIndex, item: GeoItem): GeoItem[] {
	const list: GeoItem[] = [];
	let cur: GeoItem | undefined = item;
	while (cur && cur.type !== 'state') {
		const parentType = PARENT_KEY[cur.type] as GeoType | undefined;
		cur =
			parentType && cur.parent
				? index.byKey.get(geoKey(cur.state, parentType, cur.parent))
				: undefined;
		if (cur) list.push(cur);
		else break;
	}
	const state = searchGeosByState(index, item.state, 'state')[0];
	if (state && item.type !== 'state') list.push(state);
	return list;
}

export function searchGeosByText(
	index: GeoIndex,
	text: string,
	size = 5,
): { type: GeoType; items: GeoResult[] }[] {
	const scored = searchScoredGeosByText(index, text, size);
	if (!scored) return [];
	const { anchor, top, inTypedState } = scored;
	const groups = new Map<GeoType, GeoResult[]>(
		// A direct match stays only if it matches as many query words as the anchor
		// ("baltimore city": Kansas City matched "city" alone, so it gives way to related places).
		GEO_TYPES.map((type) => [
			type,
			top
				.get(type)!
				.filter(
					(s) =>
						s.hits >= anchor!.hits &&
						// A typed state that the anchor is in: direct matches elsewhere give way.
						(!anchor!.typed || inTypedState(s.item)),
				)
				.map((s) => s.item),
		]),
	);
	prefillGroups(index, anchor.item, groups, size);
	return GEO_TYPES.map((type) => ({ type, items: groups.get(type)! })).filter(
		(group) => group.items.length,
	);
}

/** A run of query words that is the full name of one or more geos. `from`/`to` index the word list. */
export type GeoCandidate = {
	from: number;
	to: number;
	items: GeoItem[];
	upper: boolean;
	corrected: boolean;
};
export type GeoMention = {
	item: GeoItem;
	score: number;
	parts: GeoCandidate[];
	/** Close same-type places in other states that no signal could split; the picked item is first. */
	choices?: GeoItem[];
};
export type MentionWord = {
	norm: string;
	upper: boolean;
	corrected: boolean;
	/** A stop word: may sit inside a name ("valley of the sun"), never a name alone. */
	stop?: boolean;
} | null;

// Two-letter state codes that are also everyday words: a state only when typed in capitals.
const WORD_CODES = new Set(GEO_WORD_CODES);
/** A mention must score at least this (≈ a 10k town, or a small town in a named state). */
const MIN_MENTION_SCORE = 4;
/** Mentions this far below the best one are side noise ("happy" in "so happy … austin tx"). */
const MENTION_SPREAD = 1.5;
/**
 * Two same-name places in different states are "close" (a real choice, not a guess) when their
 * scores differ by less than this (log10 population scale: 1.0 = 10x population). Tuned on `npm run eval:geo`.
 */
export const AMBIGUITY_GAP = 1.0;

/**
 * Longest-first runs (up to 4 words) of consecutive words that name a geo. A null word breaks runs.
 * `minWords` > 1 finds only multi-word names (they win over vocabulary words: "salt lake city").
 */
export function searchGeoCandidatesByWords(
	index: GeoIndex,
	words: MentionWord[],
	minWords = 1,
): GeoCandidate[] {
	const found: GeoCandidate[] = [];
	for (let i = 0; i < words.length; i++) {
		for (let n = Math.min(4, words.length - i); n >= minWords; n--) {
			const run = words.slice(i, i + n);
			if (run.some((w) => !w) || run.every((w) => w!.stop)) continue;
			const text = run.map((w) => w!.norm).join(' ');
			const zip = n === 1 && /^\d{5}$/.test(text) ? index.byZip.get(text) : undefined;
			const items = zip ? [zip] : index.byName.get(text);
			if (!items) continue;
			const code = n === 1 && run[0]!.norm.length === 2;
			// An alias city listed first ("la" → Los Angeles) is a name, not just a word code.
			if (code && WORD_CODES.has(run[0]!.norm) && !run[0]!.upper && items[0].type === 'state') {
				// Lowercase "mo" / "or" counts only right after a place of that state ("springfield mo").
				const prev = found[found.length - 1];
				const st = run[0]!.norm.toUpperCase();
				if (!prev || prev.to !== i - 1 || !prev.items.some((g) => g.state === st)) continue;
			}
			found.push({
				from: i,
				to: i + n - 1,
				items,
				upper: run.some((w) => w!.upper),
				corrected: run.some((w) => w!.corrected),
			});
			i += n - 1;
			break;
		}
	}
	return found;
}

/**
 * The places a free sentence is about. Each candidate takes its best geo: population (log), +3 when
 * the sentence also names its state, +0.5 for a city; a neighborhood carries its city's population,
 * so it counts as small; an exact zip +2; a corrected word costs 1. Weak and far-behind mentions are dropped, and a
 * state named only to place a kept geo joins that geo ("tx … austin … texas" → Austin, TX).
 */
/** `prior` adds a learned score per geo (e.g. how often the user picked it). */
/** Boost a place guard gives a candidate that is no place ("my friend Jackson", "a lake"). */
export const NOISE_BOOST = -20;

export function pickGeoMentions(
	cands: GeoCandidate[],
	prior: (item: GeoItem) => number = () => 0,
	/** Receives real places (score ≥ MIN) that lost to a stronger one; callers may show them as replaced. */
	dropped?: GeoMention[],
	/** Score added per candidate from its context (e.g. "prefer X" +, "not X" −). */
	boost: (c: GeoCandidate, item: GeoItem) => number = () => 0,
	/** Splits close places by a signal (user location, previous search, geo alias); undefined = no signal. */
	resolve?: (c: GeoCandidate, items: GeoItem[]) => GeoItem | undefined,
): GeoMention[] {
	const states = new Set(
		cands.flatMap((c) => c.items.filter((i) => i.type === 'state').map((i) => i.state)),
	);
	const score = (item: GeoItem, c: GeoCandidate) =>
		(item.type === 'neighborhood' ? 1 : Math.log10(item.population + 1)) +
		(item.type !== 'state' && states.has(item.state) ? 3 : 0) +
		(item.type === 'city' ? 0.5 : 0) +
		(item.type === 'zipcode' ? 2 : 0) +
		(c.upper ? 0.5 : 0) -
		(c.corrected ? 1 : 0) +
		prior(item) +
		boost(c, item);
	// How many candidates name a place in each state (an alias city yields to a named state).
	const statesNamed = new Map<string, number>();
	for (const c of cands)
		for (const st of new Set(c.items.map((i) => i.state)))
			statesNamed.set(st, (statesNamed.get(st) || 0) + 1);
	const best = cands.map((c) => {
		// A word that names a state means the state ("utah", not Utah County).
		const state = c.items.find((i) => i.type === 'state');
		// An alias city first ("la" → Los Angeles) wins, unless a place in that state is named
		// too ("new orleans la" → the state code).
		const aliasFirst =
			state && c.items[0].type !== 'state' && (statesNamed.get(state.state) || 0) < 2;
		if (aliasFirst) return { item: c.items[0], score: score(c.items[0], c), parts: [c] };
		if (state) return { item: state, score: score(state, c), parts: [c] };
		let item = c.items[0];
		let top = -Infinity;
		const scored = c.items.map((i) => ({ i, v: score(i, c) }));
		for (const { i, v } of scored) if (v > top) [item, top] = [i, v];
		// Close same-type places in other states: a signal picks one, else both go back as a choice.
		const close = scored.filter(
			(x) =>
				x.i.type === item.type &&
				x.i.state !== item.state &&
				item.type !== 'state' &&
				x.v >= MIN_MENTION_SCORE &&
				top - x.v < AMBIGUITY_GAP,
		);
		if (!close.length) return { item, score: top, parts: [c] };
		// One option per state: the best-scoring place of each.
		const opts = [item];
		for (const x of close.sort((a, b) => b.v - a.v))
			if (!opts.some((o) => o.state === x.i.state)) opts.push(x.i);
		if (opts.length < 2) return { item, score: top, parts: [c] };
		const chosen = resolve?.(c, opts);
		if (chosen) return { item: chosen, score: scored.find((x) => x.i === chosen)!.v, parts: [c] };
		return { item, score: top, parts: [c], choices: opts };
	});
	// A guarded noise word ("a lake in michigan") is no place, so it never hides the state.
	const places = best.filter(
		(m) => m.item.type !== 'state' && boost(m.parts[0], m.item) > NOISE_BOOST,
	);
	// A state the user switches to or prefers ("austin. no, change to new york") is a place of its
	// own, unless a place in it is named too.
	const picked = (m: (typeof best)[number]) =>
		m.item.type === 'state' &&
		boost(m.parts[0], m.item) > 0 &&
		!places.some((p) => p.item.state === m.item.state);
	const pool = places.length ? [...places, ...best.filter(picked)] : best;
	const top = Math.max(...pool.map((m) => m.score));
	const kept: GeoMention[] = [];
	for (const m of pool) {
		// Context (−3 "not X") may still show it struck; a guard (−20 noise) never does.
		const context = Math.max(-3, Math.min(0, boost(m.parts[0], m.item)));
		if (m.score - context < MIN_MENTION_SCORE && m.item.type !== 'state') continue;
		if (m.score < MIN_MENTION_SCORE || m.score < top - MENTION_SPREAD) {
			// Only a place strong on its own (not just from a state named elsewhere): "austin", not "happy".
			const own = m.score - (m.item.type !== 'state' && states.has(m.item.state) ? 3 : 0) - context;
			if (dropped && own >= MIN_MENTION_SCORE && !dropped.some((d) => d.item.path === m.item.path))
				dropped.push({ ...m, parts: [...m.parts] });
			continue;
		}
		const same = kept.find((k) => k.item.path === m.item.path);
		if (same) same.parts.push(...m.parts);
		else kept.push({ ...m, parts: [...m.parts] });
	}
	// States that only place a kept geo join it. When every such geo is unwanted ("texas except
	// houston"), the state stays a place of its own.
	if (places.length) {
		for (const m of best) {
			if (m.item.type !== 'state' || picked(m)) continue;
			const inState = kept.filter((k) => k.item.state === m.item.state);
			const host = inState.find((k) => boost(k.parts[0], k.item) > -3);
			if (host) host.parts.push(...m.parts);
			else if (inState.length) kept.push({ ...m, parts: [...m.parts] });
		}
	}
	if (dropped) {
		for (let i = dropped.length - 1; i >= 0; i--)
			if (kept.some((k) => k.item.path === dropped[i].item.path)) dropped.splice(i, 1);
	}
	return kept;
}
