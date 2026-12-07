/**
 * Geo pack + offline search, shared by the server (builds packs) and the client (searches them).
 * A pack is one state's geos as compact rows; the client keeps every pack in IndexedDB.
 * Docs: docs/geo-data.md (Client geo cache).
 */
import { foldGeoText, stateDict } from './geo.js';

/** Bump when the row shape changes: clients drop their cache on mismatch. */
export const GEO_PACK_FORMAT = 1;
export const GEO_TYPES = ['state', 'county', 'city', 'zipcode', 'neighborhood'] as const;
export type GeoType = (typeof GEO_TYPES)[number];

/** [typeIndex, name, path, lat, lng, population, parent] (parent: county of a city, city of a zip/neighborhood). */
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
	const last = words[words.length - 1];
	if (last && last.length === 2 && isStateCode(last)) state ||= last;
	const partial = /\s$/.test(text) ? '' : words[words.length - 1] || '';
	return { words, partial, zip, state };
}

/** Score every item; noise words simply match nothing. Returns the top `size` per type. */
export function searchGeoItems(
	items: GeoItem[],
	text: string,
	size = 5,
): { type: GeoType; items: GeoItem[] }[] {
	const query = parseGeoQuery(text);
	if (!query.words.length && !query.zip) return [];
	// Top `size` per type, kept while scoring (no sort of every hit).
	const top = new Map<GeoType, { item: GeoItem; score: number }[]>(GEO_TYPES.map((t) => [t, []]));
	for (const item of items) {
		let hits = 0;
		let score = 0;
		if (query.zip && item.type === 'zipcode' && item.name.startsWith(query.zip)) {
			hits++;
			score += item.name === query.zip ? 40 : 20;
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
		score += Math.log10(item.population + 1);
		const list = top.get(item.type)!;
		const total = score + hits * 100;
		if (list.length === size && total <= list[size - 1].score) continue;
		let at = list.length;
		while (at > 0 && list[at - 1].score < total) at--;
		list.splice(at, 0, { item, score: total });
		if (list.length > size) list.pop();
	}
	return GEO_TYPES.map((type) => ({ type, items: top.get(type)!.map((s) => s.item) })).filter(
		(group) => group.items.length,
	);
}
