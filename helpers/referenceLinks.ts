/**
 * The search links of one geo, place or point, with one filter, for any content type
 * (docs/integration/links/standard.md). Pure: the caller fetches schools, POIs and profiles first.
 */
import type { Filter } from './filterFormat';
import { searchParentByGeo, KM_PER_MILE } from './geo';
import { boundsAround } from './schoolSearch';
import { buildLink, CONTENT_TYPES, type Search } from './searchLink';
import type { Geo } from './types/geo';

export type ReferenceGeo = Partial<Geo> & {
	/** Search around its point (`lat`, `lng`), this far: a box link, no place boundary. */
	miles?: number;
	/** A POI: the page pins it and names it in the heading. */
	poiId?: string;
};

export type ReferenceLink = { id: string; label: string; href: string };

/**
 * Narrowest first: the box around the point (`miles`) or the named place, then, for an address or
 * a school, its zip and city. A link has no address: an address alone only goes up.
 */
export function getReferenceLinks(
	geo: ReferenceGeo | null | undefined,
	filter: Filter = {},
	contentType = 'property',
	types = CONTENT_TYPES,
): ReferenceLink[] {
	if (!geo) return [];
	const link = (id: string, label: string, search: Omit<Search, 'type'>) => ({
		id,
		label,
		href: buildLink({ type: contentType, ...search }, types),
	});
	const place = (g: Partial<Geo>) =>
		link(g.path!, g.name || g.path!, { geo: { path: g.path }, filter });
	const links: ReferenceLink[] = [];
	const { miles, poiId } = geo;
	if (miles !== undefined) {
		const lat = Number(geo.lat);
		const lng = Number(geo.lng);
		const [south, west, north, east] = boundsAround(lat, lng, miles * KM_PER_MILE);
		const zoom = Math.max(6, Math.min(16, Math.round(15 - Math.log2(Math.max(miles, 0.5)))));
		const box = { ne: { lat: north, lng: east }, sw: { lat: south, lng: west }, zoom };
		links.push(
			link('around', `Within ${miles} mi`, {
				roam: true,
				box,
				filter: poiId ? { ...filter, poi: [poiId] } : filter,
			}),
		);
	} else if (geo.type !== 'address' && geo.path) {
		links.push(place(geo));
	}
	if (geo.type === 'address' || geo.type === 'school') {
		for (const kind of ['zipcode', 'city'] as const) {
			const parent = searchParentByGeo(geo as Geo, kind);
			if (parent?.path) links.push(place(parent));
		}
	}
	return links;
}
