/**
 * The links of one geo canvas answer: the graph nodes and the reply keywords. Pure: the canvas
 * fetches places, profiles, schools and POIs first.
 */
import type { GeoNodeClickEvent } from '../client/src/components/geoCanvasModel';
import type { LinkNodeInput } from '../client/src/components/geoCanvas/scene';
import { buildFilterLinks } from './geoCanvas/filterLinks';
import type { Parsed } from './geoCanvas/extract';
import type { ReplyLinkCtx } from './geoCanvas/replyLinks';
import type { GeoItem } from './geoQuery';
import { PROPERTY_FIELDS } from './filter';
import { parseFilter } from './filterFormat';
import { midpointOf, poiHref } from './poiSearch';
import { schoolHref } from './schoolSearch';
import type { SchoolRow } from './schoolSync';
import { filterQueryOf } from './searchLink';

/** "find a house close to me" with no radius typed. */
const NEAR_ME_MILES = 2;

export type CanvasPoi = { id: string; name: string; lat: number; lng: number; miles: number };

export type CanvasLinkInput = {
	parsed: Parsed;
	/** The matched places, in match order, each with its profile (or null). */
	found: { chip: { id: string }; geo: GeoItem; profile?: unknown }[];
	/** By geo path. */
	schools: Map<string, SchoolRow[]>;
	pois: Map<string, CanvasPoi[]>;
	/** The query named its place (not the user's city, not a school or POI anchor). */
	isTyped: boolean;
	/** Geo path of the user's city. */
	userPath?: string;
	/** The user's point, only for a "near me" query. */
	point?: { lat: number; lng: number } | null;
	/** A typed point or a street we know (GEO-05): its place searches around it. */
	spot?: { chipId: string; lat: number; lng: number; label: string };
};

export function getCanvasLinks({
	parsed,
	found,
	schools,
	pois,
	isTyped,
	userPath,
	point,
	spot,
}: CanvasLinkInput) {
	const events = new Map<string, GeoNodeClickEvent>();
	const nodes: LinkNodeInput[] = [];
	const schoolNodes = new Map<string, SchoolRow>();
	// The first filter link of a geo ("rent", or "all filters") is the root of its nearby list.
	const rootOf = new Map<string, string>();
	const rootHref = new Map<string, string>();
	// Geo path → its listing filters: the POI and area links of that geo keep them.
	const filterOf = new Map<string, string>();
	let schoolFilter = '';
	const under = (path: string) => rootOf.get(path) || path;
	const chip = (type: string) =>
		parsed.chips.find((c) => c.dimension?.type === type && !c.supersededBy);

	for (const { geo, profile } of found) {
		if (filterOf.has(geo.path)) continue;
		const geoLinks = buildFilterLinks(parsed, geo, profile);
		const filterQuery = filterQueryOf(geoLinks.find((l) => l.href)?.href || '');
		filterOf.set(geo.path, filterQuery);
		schoolFilter ||= filterQuery;
		// Only a POI or school was typed: its own links, no city search the user did not ask for.
		const hasPicks = pois.get(geo.path)?.length || schools.get(geo.path)?.length;
		if (!isTyped && hasPicks) continue;
		for (const l of geoLinks) {
			if (!l.href) continue;
			const id = `link:${geo.path}:${l.id}`;
			events.set(id, { type: 'link', href: l.href, geo, filterId: l.id, label: l.label });
			nodes.push({ id, geoId: geo.path, label: l.label.split(' · ').slice(1).join(' · ') });
			if (rootOf.has(geo.path)) continue;
			rootOf.set(geo.path, id);
			rootHref.set(geo.path, l.href);
		}
	}

	const [poiGeo, poiList] = [...pois].find(([, list]) => list.length) || [];
	const firstPoi = poiList?.[0];
	const firstSchool = [...schools.values()].find((list) => list.length)?.[0];
	const replyLinks: ReplyLinkCtx = {
		geoHref: rootHref,
		chipGeo: new Map(found.map((m) => [m.chip.id, m.geo.path])),
		poiHref: firstPoi && poiHref(firstPoi, firstPoi.miles, filterOf.get(poiGeo!)),
		schoolHref:
			(firstSchool && schoolHref(firstSchool, parseFilter(PROPERTY_FIELDS, schoolFilter))) ||
			undefined,
		schoolChipId: chip('school')?.id,
		choiceHref: new Map(
			parsed.chips
				.flatMap((c) => c.choices || [])
				.map((g) => {
					const href = buildFilterLinks(parsed, g, null).find((l) => l.href)?.href;
					return [g.path, href || ''];
				})
				.filter(([, href]) => href) as [string, string][],
		),
	};

	// Top schools hang under the root filter link as info nodes: a pick shows the school's article.
	for (const [geoId, list] of schools) {
		for (const s of list) {
			const id = `school:${geoId}:${s.id}`;
			schoolNodes.set(id, s);
			const label = s.rating ? `${s.name} · ${s.rating}/10` : s.name;
			nodes.push({ id, geoId: under(geoId), label, info: true });
		}
	}
	// POI picks (a workplace, or the nearest places of a kind) link to homes around each one.
	for (const [geoId, list] of pois) {
		for (const p of list) {
			const id = `poi:${geoId}:${p.id}`;
			events.set(id, {
				type: 'poi',
				href: poiHref(p, p.miles, filterOf.get(geoId)),
				geo: found.find((m) => m.geo.path === geoId)?.geo || null,
				poi: p,
			});
			nodes.push({ id, geoId: under(geoId), label: `${p.name} · ${p.miles} mi` });
		}
	}

	// Search-area links ("within an hour of Austin", "halfway between …") hang under the root.
	const addArea = (
		id: string,
		geo: GeoItem,
		filterId: string,
		label: string,
		at: { lat: number; lng: number },
		miles: number,
	) => {
		const href = poiHref(at, miles, filterOf.get(geo.path));
		events.set(id, { type: 'link', href, geo, filterId, label });
		nodes.push({ id, geoId: under(geo.path), label });
	};
	const radius = chip('radius');
	const miles = radius?.dimension?.miles;
	if (miles) {
		for (const { chip: c, geo } of found) {
			const at = c.id === spot?.chipId ? spot : geo;
			addArea(`radius:${geo.path}`, geo, 'radius', radius!.label, at, miles);
		}
	}
	// "find a house close to me", a typed point or a street we know: homes around that point.
	const center = spot ?? point;
	const home =
		center &&
		(found.find((m) => (spot ? m.chip.id === spot.chipId : m.geo.path === userPath)) || found[0]);
	if (center && home) {
		const r = miles ?? NEAR_ME_MILES;
		const label = `Near ${spot?.label ?? 'you'} · ${r} mi`;
		addArea('nearMe', home.geo, 'nearMe', label, center, r);
	}
	if (chip('midpoint') && found.length >= 2) {
		const [a, b] = found;
		const mid = midpointOf(a.geo, b.geo);
		const r = miles ?? mid.miles;
		const id = `midpoint:${a.geo.path}:${b.geo.path}`;
		addArea(id, a.geo, 'midpoint', `Midpoint · ${r} mi`, mid, r);
	}

	return { replyLinks, events, nodes, schoolNodes, schoolFilter };
}
