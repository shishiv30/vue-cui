import { SCHOOL_PACK_FORMAT, unpackSchoolRows, type SchoolRow } from '../../../helpers/schoolSync';
import {
	searchSchoolsByName,
	searchSchoolsByArea,
	type SchoolArea,
	type SchoolQuery,
} from '../../../helpers/schoolSearch';
import { statePackCache } from './statePackCache';

/** Offline school cache (IndexedDB store `school`). A state pack is big, e.g. TX ~10k rows. */
const cache = statePackCache<SchoolRow>('school', {
	format: SCHOOL_PACK_FORMAT,
	unpack: unpackSchoolRows,
});

export const loadSchools = cache.load;
export const syncSchools = cache.sync;

/** Schools of the stored states (or of `state` only) matching the query; a name may match in part. */
export function searchSchoolsByQueryOffline(q: SchoolQuery = {}, state?: string): SchoolRow[] {
	return searchSchoolsByName(cache.searchRowsByState(state), q);
}

/** Best schools of a geo (state, city, zip, county, neighborhood). Its state must be synced. */
export function searchSchoolsByAreaOffline(
	area: SchoolArea,
	q: SchoolQuery,
	size = 5,
): SchoolRow[] {
	return searchSchoolsByArea(cache.searchRowsByState(area.state), area, q, size);
}
