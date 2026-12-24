/** A typed street (GEO-05) against the addresses we hold: schools and POIs. No outside geocoder. */
import { poiAddressGeo } from '../../helpers/poiSearch.js';
import { toAddressGeo } from '../../helpers/geo.js';
import { streetKey } from '../../helpers/geoCanvas/typedPlace.js';
import { allPoiRows } from './poiRows.js';
import { allSchoolRows } from './schoolRows.js';

export type StreetQuery = { street: string; zip?: string; city?: string; state?: string };

/** The `address` geo of the school or POI at that street, in that zip or city; else null. */
export function searchAddressByStreet({ street, zip, city, state }: StreetQuery) {
	const key = streetKey(street);
	const town = city?.trim().toLowerCase();
	const inPlace = (row: { zip?: string; city?: string }, rowState?: string) =>
		zip
			? row.zip?.slice(0, 5) === zip
			: !!town && rowState === state && row.city?.toLowerCase() === town;
	if (!/^\d+-/.test(key) || !(zip || (town && state))) return null;
	const school = allSchoolRows().find((r) => inPlace(r, r.state) && streetKey(r.street) === key);
	if (school) {
		return toAddressGeo(school);
	}
	const poi = allPoiRows().find(
		(r) => inPlace(r, r.state) && !r.address.startsWith('Near ') && streetKey(r.address) === key,
	);
	return poi ? poiAddressGeo(poi) : null;
}
