/**
 * GEO-05: a typed point ("30.267, -97.743") or street address in the search text. The words are
 * blanked before the parser reads the query, so numbers never become prices or beds and a street
 * named "Austin Ave" is not the city. A typed point is personal: 3 decimals, never logged, never
 * in a feedback record. Pure; the lookups are passed in.
 */
import type { GeoItem } from '../geoQuery';
import { geoSlug } from '../geo';
import type { Geo } from '../types/geo';
import { geoLabel, type Parsed } from './extract';

export type TypedPlace = { start: number; end: number; raw: string } & (
	{ kind: 'point'; lat: number; lng: number } | { kind: 'address'; street: string; zip?: string }
);

// Two decimals at least, and a western (or lettered) longitude: prices and "2,3 bed" never fit.
const POINT =
	/(?<![\w.$-])(?:lat(?:itude)?\s*[:=]?\s*)?(-?\d{1,2}\.\d{2,})\s*°?\s*([ns])?(?:\s*[,/]\s*|\s+)(?:(?:lng|lon|long|longitude)\s*[:=]?\s*)?(-?\d{1,3}\.\d{2,})\s*°?\s*([we](?![a-z]))?(?!\w|\.\d)/i;

const SUFFIX =
	'st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|way|pl|place|ter|terrace|pkwy|parkway|hwy|highway|cir|circle|trl|trail|loop';
/** These also end ordinary phrases ("a great place"): the name must be capitalized or closed. */
const LOOSE = /^(?:way|place|court|drive|trail|loop|circle|lane)$/i;
/** Words of a query, never of a street name between the house number and the suffix. */
const NOT_NAME =
	'bed|beds|bedroom|bedrooms|bath|baths|br|ba|bd|min|mins|minute|minutes|mile|miles|mi|acre|acres|car|story|stories|sqft|sq|ft|feet|year|years|yr|old|k|m|grand|thousand|million|max|budget|in|near|to|of|the|a|an|on|with|and|or|for|under|over|from|by|at|house|houses|home|homes|condo|garage|lot|need|want|any|no|not|all|people|kids';
const ADDRESS = new RegExp(
	`(?<![\\w.$,-])(\\d{1,6})\\s+((?:(?!(?:${NOT_NAME})\\b)(?:\\d+(?:st|nd|rd|th)|[a-z][a-z'’.-]*)\\s+){1,4}?)(${SUFFIX})(?![a-z])\\.?`,
	'i',
);

const round = (n: number) => Math.round(n * 1000) / 1000;

function findPoint(text: string): TypedPlace | null {
	const m = POINT.exec(text);
	if (!m) return null;
	const lat = Number(m[1]) * (m[2]?.toLowerCase() === 's' ? -1 : 1);
	let lng = Number(m[3]);
	if (m[4]?.toLowerCase() === 'w') lng = -Math.abs(lng);
	if (lat < -15 || lat > 72 || Math.abs(lng) < 60 || Math.abs(lng) > 180) return null;
	if (lng > 0 && !m[4]) return null;
	const [start, end] = [m.index, m.index + m[0].length];
	return { kind: 'point', start, end, raw: m[0], lat: round(lat), lng: round(lng) };
}

function findAddress(text: string): TypedPlace | null {
	const m = ADDRESS.exec(text);
	if (!m) return null;
	const [raw, , name, suffix] = m;
	const [start, end] = [m.index, m.index + raw.length];
	const after = text.slice(end);
	if (LOOSE.test(suffix) && !/^[A-Z0-9]/.test(name) && !/^\s*(?:$|,|\d{5}\b)/.test(after)) {
		return null;
	}
	const zip = /\b(\d{5})(?:-\d{4})?\b/.exec(after)?.[1];
	return { kind: 'address', start, end, raw, street: raw.replace(/\.$/, ''), ...(zip && { zip }) };
}

/** The first typed point, else the first street address, else null. */
export function findTypedPlace(text: string): TypedPlace | null {
	return findPoint(text) || findAddress(text);
}

/** The query as the parser reads it: the typed words blanked, every other index unchanged. */
export function blankTyped(text: string, typed: TypedPlace | null) {
	return typed
		? text.slice(0, typed.start) + ' '.repeat(typed.end - typed.start) + text.slice(typed.end)
		: text;
}

const STREET_WORDS: Record<string, string> = {
	street: 'st',
	avenue: 'ave',
	road: 'rd',
	boulevard: 'blvd',
	drive: 'dr',
	lane: 'ln',
	court: 'ct',
	place: 'pl',
	terrace: 'ter',
	parkway: 'pkwy',
	highway: 'hwy',
	circle: 'cir',
	trail: 'trl',
	north: 'n',
	south: 's',
	east: 'e',
	west: 'w',
};

/** One spelling per street: `7700 West Parmer Lane Bldg C` and `7700 W Parmer Ln` are equal. */
export function streetKey(street: string) {
	const line = String(street || '').replace(
		/(?:,|\s(?:bldg|building|suite|ste|unit|apt|floor|fl)\b|\s#).*$/i,
		'',
	);
	return geoSlug(line)
		.split('-')
		.map((word) => STREET_WORDS[word] || word)
		.join('-');
}

export type TypedLookups = {
	/** The places around a point (`/api/geo/locate`), else the nearest centers. */
	searchGeoByPoint: (lat: number, lng: number) => Promise<GeoItem | null>;
	/** A school or POI at this street in that zip or city; null when we do not know it. */
	searchAddressByStreet: (query: {
		street: string;
		zip?: string;
		city?: string;
		state?: string;
	}) => Promise<Geo | null>;
};

export type TypedResult = {
	/** The point to search around; only when it is exact. */
	spot?: { chipId: string; lat: number; lng: number; label: string };
	/** A typed point we could not place: search nothing rather than another place. */
	failed?: boolean;
	/** The street was not found: the place answering instead ('' = none was typed). */
	approximate?: string;
};

/** Adds the place of a typed point to `result`, and finds the spot of a typed address. */
export async function resolveTyped(
	result: Parsed,
	text: string,
	typed: TypedPlace,
	lookups: TypedLookups,
): Promise<TypedResult> {
	if (typed.kind === 'point') {
		const geo = await lookups.searchGeoByPoint(typed.lat, typed.lng);
		if (!geo) return { failed: true };
		const id = `place:point:${typed.start}`;
		result.chips.push({
			id,
			kind: 'place',
			label: geoLabel(geo),
			original: text.slice(typed.start, typed.end),
			start: typed.start,
			end: typed.end,
			source: 'regex',
			level: 'exact',
			geo,
		});
		return { spot: { chipId: id, lat: typed.lat, lng: typed.lng, label: 'this point' } };
	}
	const chip = result.chips.find((c) => c.kind === 'place' && !c.supersededBy && c.geo);
	const geo = chip?.geo;
	const zip = typed.zip ?? (geo?.type === 'zipcode' ? geo.name : undefined);
	const city = geo?.type === 'city' ? { city: geo.name, state: geo.state } : undefined;
	const found =
		zip || city
			? await lookups.searchAddressByStreet({ street: typed.street, ...(zip ? { zip } : city) })
			: null;
	if (chip && found?.lat !== undefined && found.lng !== undefined) {
		return {
			spot: {
				chipId: chip.id,
				lat: round(found.lat),
				lng: round(found.lng),
				label: typed.street,
			},
		};
	}
	return { approximate: geo ? geoLabel(geo) : '' };
}
