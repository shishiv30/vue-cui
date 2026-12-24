/** Geo kinds a page can have (`geoType` in helpers/geo.ts, `school` pages included). */
export type GeoKind =
	'state' | 'county' | 'city' | 'zipcode' | 'neighborhood' | 'address' | 'school';

/**
 * The one geo object of a page (`data.geo` in the page model, `store.geo` on the client).
 * Built only by `toPageGeo` (helpers/geo.ts); the breadcrumb is rendered from it.
 * Upstream ids stay server-side (`searchGeoIdsByGeo`).
 */
export type Geo = {
	type: GeoKind;
	/** Upper-case state code, e.g. `TX`. */
	state: string;
	/** Display name when known (`Travis County`), else the path slug with spaces. */
	county?: string;
	city?: string;
	zipcode?: string;
	neighborhood?: string;
	/** Street part, address pages only. */
	address?: string;
	/** School pages only. */
	schoolId?: string;
	schoolName?: string;
	/** Geo path without the page prefix, e.g. `tx/austin` (`getPathByGeo`). */
	path: string;
	/** Display name when the source carries one. */
	name?: string;
	lat?: number;
	lng?: number;
};
