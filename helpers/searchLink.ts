/**
 * One builder and one reader for a whole search or item link
 * (docs/integration/links/standard.md), for any content type. Pure: server and browser.
 */
import { PROPERTY_FIELDS } from './filter';
import { formatFilter, parseFilter, type Filter, type FilterField } from './filterFormat';
import { cleanGeoPath, getGeoByPath, getPathByGeo } from './geo';
import { mapCoordsQuery, parseMapCoords, type MapCoords } from './url';
import type { Geo } from './types/geo';

export type ContentType = { type: string; fields: FilterField[] };
export type Search = {
	type: string;
	/** A place. It wins over `roam`; an item has none. */
	geo?: Partial<Geo>;
	/** `search` in the path: the map box decides the area. */
	roam?: boolean;
	/** Id of an item page (`detail_<id>`). */
	item?: string;
	filter: Filter;
	box?: MapCoords;
};

export const CONTENT_TYPES: ContentType[] = [{ type: 'property', fields: PROPERTY_FIELDS }];

const ITEM = 'detail_';
const ROAM = 'search';
/** Path segments of a place, by geo type (the others have 3). */
const GEO_DEPTH: Record<string, number> = { state: 1, county: 2, city: 2, zipcode: 2 };

export function buildLink(search: Search, types = CONTENT_TYPES): string {
	const { type, geo, roam, item, filter = {}, box } = search;
	const fields = types.find((entry) => entry.type === type)?.fields;
	if (!fields) {
		throw new Error(`Unknown content type: ${type}`);
	}
	const pathField = fields.find((field) => field.inPath);
	const word = pathField && pathField.inPath?.[filter[pathField.key]];
	const roamWord = roam ? ROAM : '';
	const place = item
		? [ITEM + encodeURIComponent(item), roamWord]
		: [geo ? geo.path || getPathByGeo(geo) : roamWord];
	const path = ['', type, ...place, word].filter((part, i) => i === 0 || part).join('/');
	const query = [
		box ? new URLSearchParams(mapCoordsQuery(box, box.zoom)).toString() : '',
		formatFilter(word ? fields.filter((field) => field !== pathField) : fields, filter),
	]
		.filter(Boolean)
		.join('&');
	return query ? `${path}?${query}` : path;
}

/** Filters of a search link as a query string, status included, no box. Not a link → ''. */
export function filterQueryOf(href: string, types = CONTENT_TYPES): string {
	const search = parseLink(href, types);
	const fields = types.find((entry) => entry.type === search?.type)?.fields;
	return search && fields ? formatFilter(fields, search.filter) : '';
}

function readItem(id: string) {
	try {
		return decodeURIComponent(id);
	} catch {
		return id;
	}
}

function readGeo(segments: string[]) {
	const path = cleanGeoPath(segments.join('/'));
	const parts = path.split('/');
	if (parts.some((part) => !part || part === ROAM)) {
		return null;
	}
	const geo = getGeoByPath(path);
	return geo && parts.length === (GEO_DEPTH[geo.type] ?? 3) ? { ...geo, path } : null;
}

/** A path or full URL → the search. Not a search or item link of a known type → null. */
export function parseLink(url: string, types = CONTENT_TYPES): Search | null {
	const [, path, query = ''] = String(url || '')
		.replace(/^([a-z]+:)?\/\/[^/?#]*/i, '')
		.match(/^([^?#]*)(?:\?([^#]*))?/) as RegExpMatchArray;
	const [name, ...rest] = path.replace(/^\/|\/+$/g, '').split('/');
	const type = types.find((entry) => entry.type === name.toLowerCase());
	if (!type) {
		return null;
	}
	const pathField = type.fields.find((field) => field.inPath);
	const last = rest[rest.length - 1]?.toLowerCase();
	const status = Object.entries(pathField?.inPath ?? {}).find(([, word]) => word === last);
	if (status) {
		rest.pop();
	}

	const search: Search = { type: type.type, filter: parseFilter(type.fields, query) };
	const [head = '', tail] = rest;
	if (head.startsWith(ITEM)) {
		const id = head.slice(ITEM.length);
		if (!id || rest.length > 2 || (rest.length === 2 && tail !== ROAM)) {
			return null;
		}
		search.item = readItem(id);
		if (tail) search.roam = true;
	} else if (head === ROAM && rest.length === 1) {
		search.roam = true;
	} else {
		const geo = rest.some((segment) => segment.startsWith(ITEM)) ? null : readGeo(rest);
		if (!geo) {
			return null;
		}
		search.geo = geo;
	}

	// the path word wins over a status left in the query by an old link
	if (pathField && status) {
		search.filter[pathField.key] = status[0];
	}
	const params = new URLSearchParams(query);
	const box = parseMapCoords({
		ne: params.get('ne'),
		sw: params.get('sw'),
		zoom: params.get('zoom') ?? '',
	});
	if (box) search.box = box;
	return search;
}

/** A search link of ours in its written form. Not a relative search path (no items) → null. */
export function getSearchUrlByLink(url: unknown): string | null {
	if (typeof url !== 'string' || url.length > 1000 || !/^\/(?![/\\])/.test(url)) return null;
	const search = parseLink(url);
	return search && !search.item ? buildLink(search) : null;
}
