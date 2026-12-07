/**
 * Geo pack + offline search, shared by the server (builds packs) and the client (searches them).
 * A pack is one state's geos as compact rows; the client keeps every pack in IndexedDB.
 * Docs: docs/geo-data.md (Client geo cache).
 */
import { foldGeoText, stateDict } from './geo.js';

/** Bump when the row shape changes: clients drop their cache on mismatch. */
export const GEO_PACK_FORMAT = 2;
export const GEO_TYPES = ['state', 'county', 'city', 'zipcode', 'neighborhood'] as const;
export type GeoType = (typeof GEO_TYPES)[number];

/**
 * [typeIndex, name, path, lat, lng, population, parent, fips]
 * parent: county of a city, city of a zip/neighborhood. fips: county FIPS (counties only, else '').
 */
export type GeoRow = [number, string, string, number, number, number, string, string];

export type GeoItem = {
	type: GeoType;
	name: string;
	state: string;
	path: string;
	lat: number;
	lng: number;
	population: number;
	parent: string;
	/** County FIPS (`48453`); '' for other types. */
	fips: string;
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
				type === 'county' ? String(item.id || '') : '',
			];
			(packs[item.state] ||= []).push(row);
		}
	});
	return packs;
}

/** Client: rows of one state → searchable items (words precomputed once). */
export function unpackGeoRows(state: string, rows: GeoRow[]): GeoItem[] {
	return rows.map(([index, name, path, lat, lng, population, parent, fips = '']) => {
		const type = GEO_TYPES[index];
		const words = nameWords(name);
		if (type === 'state') words.push(state.toLowerCase());
		return { type, name, state, path, lat, lng, population, parent, fips, words };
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
	/** Exact codes: zip `78717` → [zip], county FIPS `06085` → [county]; a code that is both → [zip, county]. */
	byCode: Map<string, GeoItem[]>;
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
		byCode: new Map(),
	};
	for (const item of sorted) {
		pushTo(index.byType, item.type, item);
		pushTo(index.byStateType, `${item.state}|${item.type}`, item);
		const key = geoKey(item.state, item.type, item.name);
		if (!index.byKey.has(key)) index.byKey.set(key, item);
		if (item.type === 'zipcode') pushTo(index.byCode, item.name, item);
		if (item.fips) pushTo(index.byCode, item.fips, item);
		if (item.parent) {
			const parentType: GeoType = item.type === 'city' ? 'county' : 'city';
			pushTo(index.children, geoKey(item.state, parentType, item.parent), item);
		}
	}
	return index;
}

/** Lists to fill a type group from, closest relation first (see docs/geo-data.md, Prefill). */
function relatedLists(index: GeoIndex, anchor: GeoItem, type: GeoType): GeoItem[][] {
	const { state } = anchor;
	if (anchor.type === 'state') return [index.byStateType.get(`${state}|${type}`) || []];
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
	if (type === 'county') return county ? [[county]] : [];
	if (type === 'city') {
		if (anchor.type === 'county')
			return [index.children.get(geoKey(state, 'county', anchor.name)) || []];
		return city ? [[city]] : [];
	}
	// zipcode / neighborhood
	if (city) {
		return [
			(index.children.get(geoKey(state, 'city', city.name)) || []).filter((i) => i.type === type),
		];
	}
	const countyCities = new Set(
		(index.children.get(geoKey(state, 'county', anchor.name)) || []).map((c) => c.name),
	);
	return [
		(index.byStateType.get(`${state}|${type}`) || []).filter((i) => countyCities.has(i.parent)),
	];
}

/** The `count` geos of a type closest to the anchor (any state). */
function nearest(index: GeoIndex, anchor: GeoItem, type: GeoType, count: number): GeoItem[] {
	const cos = Math.cos((anchor.lat * Math.PI) / 180);
	const best: { item: GeoItem; d: number }[] = [];
	for (const item of index.byType.get(type) || []) {
		const dx = (item.lng - anchor.lng) * cos;
		const dy = item.lat - anchor.lat;
		const d = dx * dx + dy * dy;
		if (best.length === count && d >= best[count - 1].d) continue;
		let at = best.length;
		while (at > 0 && best[at - 1].d > d) at--;
		best.splice(at, 0, { item, d });
		if (best.length > count) best.pop();
	}
	return best.map((b) => b.item);
}

/** Fill each group to `size`: direct matches, then related to the anchor, then nearest. */
function prefillGroups(
	index: GeoIndex,
	anchor: GeoItem,
	top: Map<GeoType, GeoResult[]>,
	size: number,
) {
	const fill = (type: GeoType, lists: GeoItem[][]) => {
		const list = top.get(type)!;
		const seen = new Set(list.map((i) => i.path));
		seen.add(anchor.path);
		for (const item of lists.flat()) {
			if (list.length >= size) break;
			if (seen.has(item.path)) continue;
			seen.add(item.path);
			list.push({ ...item, suggested: true });
		}
	};
	for (const type of GEO_TYPES) {
		if (type === 'state') continue;
		fill(type, relatedLists(index, anchor, type));
		if (top.get(type)!.length < size) fill(type, [nearest(index, anchor, type, size * 2)]);
	}
	// State row: no filler. The anchor's state first, then the states the other rows show, in order.
	const states = GEO_TYPES.filter((type) => type !== 'state').flatMap((type) =>
		top.get(type)!.map((item) => index.byStateType.get(`${item.state}|state`)?.[0]),
	);
	fill('state', [
		[index.byStateType.get(`${anchor.state}|state`)?.[0], ...states].filter(Boolean) as GeoItem[],
	]);
}

/**
 * Score every item (noise words match nothing), keep the top `size` per type, then prefill every
 * type group from the best match (the anchor). Returns all types when anything matched.
 */
export function searchGeoItems(
	index: GeoIndex,
	text: string,
	size = 5,
): { type: GeoType; items: GeoResult[] }[] {
	const query = parseGeoQuery(text);
	if (!query.words.length && !query.zip) return [];
	// An exact zip or county FIPS knows its own state; it beats a typed state ("78717 ca" → TX).
	// Both a zip and a FIPS ("06085": Unionville CT zip, Santa Clara CA county): the typed state picks; else the zip.
	const codes = (query.zip.length === 5 && index.byCode.get(query.zip)) || [];
	const exactCode =
		codes.find((i) => i.state.toLowerCase() === query.state) ||
		codes.find((i) => i.type === 'zipcode') ||
		codes[0];
	if (exactCode) {
		query.state = exactCode.state.toLowerCase();
		// A typed state code is then just a (wrong or redundant) hint: drop it as a word too.
		query.words = query.words.filter((w) => !(w.length === 2 && isStateCode(w)));
		if (!query.words.includes(query.partial)) query.partial = '';
	}
	// Top `size` per type, kept while scoring (no sort of every hit). Items come biggest first,
	// so on equal score the bigger place stays ahead.
	const top = new Map<GeoType, { item: GeoItem; score: number; hits: number }[]>(
		GEO_TYPES.map((t) => [t, []]),
	);
	const inTypedState = (item: GeoItem) => !!query.state && item.state.toLowerCase() === query.state;
	let anchor: { item: GeoItem; score: number; hits: number } | null = null;
	for (const item of index.items) {
		let hits = 0;
		let score = 0;
		if (query.zip && item.type === 'zipcode' && item.name.startsWith(query.zip)) {
			hits++;
			score += item.name === query.zip ? 40 : 20;
		} else if (query.zip && item.fips === query.zip) {
			hits++;
			score += 40;
		}
		let covered = 0;
		for (const word of query.words) {
			const exact = item.words.includes(word);
			const prefix =
				!exact &&
				word === query.partial &&
				word.length >= 2 &&
				item.words.some((w) => w.startsWith(word));
			if (exact || prefix) {
				hits++;
				covered++;
				score += exact ? 10 : 6;
			}
		}
		if (!hits) continue;
		if (covered) score += (10 * covered) / item.words.length;
		if (query.state && item.state.toLowerCase() === query.state) score += 5;
		// A neighborhood carries its whole city's population, so it gets no size boost.
		if (item.type !== 'neighborhood') score += Math.log10(item.population + 1);
		const total = score + hits * 100;
		// A match in the typed state always beats one elsewhere ("clara fl": Santa Clara FL over Clara MS).
		const better =
			!anchor ||
			(inTypedState(item) === inTypedState(anchor.item)
				? total > anchor.score
				: inTypedState(item));
		if (better) anchor = { item, score: total, hits };
		const list = top.get(item.type)!;
		if (list.length === size && total <= list[size - 1].score) continue;
		let at = list.length;
		while (at > 0 && list[at - 1].score < total) at--;
		list.splice(at, 0, { item, score: total, hits });
		if (list.length > size) list.pop();
	}
	if (!anchor) return [];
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
						(!inTypedState(anchor!.item) || inTypedState(s.item)),
				)
				.map((s) => s.item),
		]),
	);
	prefillGroups(index, anchor.item, groups, size);
	return GEO_TYPES.map((type) => ({ type, items: groups.get(type)! })).filter(
		(group) => group.items.length,
	);
}
