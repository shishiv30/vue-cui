import type { GeoItem } from '../geoQuery';
import {
	hasFullName,
	parseSchoolQuery,
	schoolNameWords,
	type SchoolMatch,
	type SchoolQuery,
} from '../schoolSearch';
import { benchChips, geoLabel, hasSignal, type Parsed } from './extract';

/**
 * The place a query gets when it names none. GeoCanvas and the feedback replay share this, so the
 * replay sees the same places the user saw. Order: a named anchor ("I work at Apple"), a school
 * name, then the user's own city when the query asks for something. A POI or school search with no
 * typed place needs the user's location; without it nothing is guessed (source `locate`), except
 * a school whose full name is unique.
 */
export type PlaceLookups = {
	searchGeoByText: (text: string) => GeoItem | null;
	/** Load the school rows first if needed, then the best match. */
	searchSchoolByName: (q: SchoolQuery) => Promise<SchoolMatch | undefined>;
	/** The anchor's site nearest `near`, as a geo. */
	searchGeoByPoiName: (name: string, near: GeoItem) => Promise<GeoItem | null>;
	/** The user's city: ask once (null = denied or unknown). */
	searchUserGeo: () => Promise<GeoItem | null>;
};

/**
 * Where the added place came from; `anchor` and `user` depend on the user's location. `locate`: no
 * place, the search needs the user's location (denied or unknown) or a typed city.
 */
export type PlaceSource = 'typed' | 'anchor' | 'school' | 'user' | 'locate' | 'none' | 'stale';

/** Adds the runtime place chip to `result` when it has none. `stale` aborts after each wait. */
export async function addRuntimePlace(
	result: Parsed,
	text: string,
	userGeo: GeoItem | null,
	lookups: PlaceLookups,
	stale: () => boolean = () => false,
): Promise<PlaceSource> {
	if (hasSignal(result)) return 'typed';
	const poiChip = result.chips.find((c) => c.dimension?.poi && !c.supersededBy);
	const anchor = poiChip?.dimension!.poi!.kind === 'anchor' ? poiChip : undefined;
	const schoolChip = result.chips.find((c) => c.dimension?.type === 'school' && !c.supersededBy);
	// A POI or school with no typed place: the ones nearest the user, so locate first.
	if ((poiChip || schoolChip) && !userGeo) userGeo = await lookups.searchUserGeo();
	if (stale()) return 'stale';
	// Any named anchor ("I work at Apple", "close to apple office"): its site nearest the user.
	const anchorGeo =
		anchor && userGeo
			? await lookups.searchGeoByPoiName(anchor.dimension!.poi!.name!, userGeo)
			: null;
	if (stale()) return 'stale';
	// "near me" (not negated): around the user's own location. A named workplace wins.
	const nearMe =
		!anchorGeo &&
		result.chips.some((c) => c.dimension?.derive === 'userLocation' && !c.supersededBy);
	if (nearMe && !userGeo && !poiChip && !schoolChip) {
		userGeo = await lookups.searchUserGeo();
		if (stale()) return 'stale';
	}
	// The school's name comes from its live chip: a struck one ("not near Elsa England
	// Elementary") looks up nothing. A school search always has a geo: the typed place (handled
	// above), else the user's city; without a location, the city of a school with a unique name.
	const schoolQuery = schoolChip ? parseSchoolQuery(text) : null;
	const name = schoolChip && schoolQuery ? schoolNameWords(schoolChip.original, []) : [];
	const match =
		!anchorGeo && name.length
			? await lookups.searchSchoolByName({ ...schoolQuery, name, near: userGeo ?? undefined })
			: undefined;
	if (stale()) return 'stale';
	// Located: the nearest school of that name wins over the user's city, but only on a full name
	// (a loose match must not move the search away).
	const isNamed = match && (userGeo ? hasFullName(match.school, name) : match.isOnly);
	const schoolGeo = isNamed
		? lookups.searchGeoByText(`${match.school.city} ${match.school.state}`)
		: null;
	const userPlace = benchChips(result).length || schoolChip ? userGeo : null;
	const geo = anchorGeo || schoolGeo || userPlace;
	if (!geo) return poiChip || schoolChip ? 'locate' : 'none';
	const source: PlaceSource = anchorGeo ? 'anchor' : schoolGeo ? 'school' : 'user';
	const named = anchorGeo ? anchor : schoolChip;
	const at = named ? { start: named.start, end: named.end } : { start: 0, end: text.length };
	result.chips.push({
		id: `place:${source}:${at.start}`,
		kind: 'place',
		label: geoLabel(geo),
		original: text.slice(at.start, at.end),
		source: 'alias',
		level: 'exact',
		geo,
		...at,
	});
	return source;
}
