import type { GeoItem } from '../geoQuery';
import { parseSchoolQuery, schoolNameWords, type SchoolQuery } from '../schoolSearch';
import type { SchoolRow } from '../schoolSync';
import { benchChips, geoLabel, hasSignal, type Parsed } from './extract';

/**
 * The place a query gets when it names none. GeoCanvas and the feedback replay share this, so the
 * replay sees the same places the user saw. Order: a named anchor ("I work at Apple"), a school
 * name found in the stored schools, then the user's own city when the query asks for something.
 */
export type PlaceLookups = {
	findGeo: (text: string) => GeoItem | null;
	/** Load the school rows first if needed, then the best match. */
	findSchool: (q: SchoolQuery) => Promise<SchoolRow | undefined>;
	/** The anchor's site nearest `near` (else its main site), as a geo. */
	anchorPlace: (name: string, near: GeoItem | null) => Promise<GeoItem | null>;
	/** The user's city: ask once (null = denied or unknown). */
	locate: () => Promise<GeoItem | null>;
};

/** Where the added place came from; `anchor` and `user` depend on the user's location. */
type PlaceSource = 'typed' | 'anchor' | 'school' | 'user' | 'none' | 'stale';

/** Adds the runtime place chip to `result` when it has none. `stale` aborts after each wait. */
export async function addRuntimePlace(
	result: Parsed,
	text: string,
	userGeo: GeoItem | null,
	lookups: PlaceLookups,
	stale: () => boolean = () => false,
): Promise<PlaceSource> {
	if (hasSignal(result)) return 'typed';
	const anchor = result.chips.find((c) => c.dimension?.poi?.kind === 'anchor' && !c.supersededBy);
	// The employer's site nearest the user: locate first; denied → its main site. A named
	// place ("near Harker") needs no location.
	if (anchor?.dimension?.poi?.workplace && !userGeo) userGeo = await lookups.locate();
	if (stale()) return 'stale';
	const anchorGeo = anchor
		? await lookups.anchorPlace(anchor.dimension!.poi!.name!, userGeo)
		: null;
	if (stale()) return 'stale';
	// "near me" (not negated): around the user's own location. A named workplace wins.
	const nearMe =
		!anchorGeo &&
		result.chips.some((c) => c.dimension?.derive === 'userLocation' && !c.supersededBy);
	if (nearMe && !userGeo) {
		userGeo = await lookups.locate();
		if (stale()) return 'stale';
	}
	// The school's name comes from its live chip: a struck one ("not near Elsa England
	// Elementary") looks up nothing. A school search always has a geo: the typed place (handled
	// above), else the user's city; only without a location is the school's own city used.
	const schoolChip = result.chips.find((c) => c.dimension?.type === 'school' && !c.supersededBy);
	if (schoolChip && !anchorGeo && !userGeo) {
		userGeo = await lookups.locate();
		if (stale()) return 'stale';
	}
	const schoolQuery = schoolChip ? parseSchoolQuery(text) : null;
	const name = schoolChip && schoolQuery ? schoolNameWords(schoolChip.original, []) : [];
	const school =
		!anchorGeo && !userGeo && name.length
			? await lookups.findSchool({ ...schoolQuery, name })
			: undefined;
	if (stale()) return 'stale';
	const schoolGeo = !userGeo && school ? lookups.findGeo(`${school.city} ${school.state}`) : null;
	const userPlace = benchChips(result).length || schoolChip ? userGeo : null;
	const geo = anchorGeo || schoolGeo || userPlace;
	if (!geo) return 'none';
	const source: PlaceSource = anchorGeo ? 'anchor' : schoolGeo ? 'school' : 'user';
	const named = anchorGeo ? anchor : schoolChip;
	const at = named ? { start: named.start, end: named.end } : { start: 0, end: text.length };
	result.chips.push({
		id: `place:${source}:${at.start}`,
		kind: 'place',
		label: geoLabel(geo),
		original: text.slice(at.start, at.end),
		corrected: false,
		geo,
		...at,
	});
	return source;
}
