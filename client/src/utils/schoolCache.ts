import { SCHOOL_PACK_FORMAT, unpackSchoolRows, type SchoolRow } from '../../../helpers/schoolSync';
import {
	matchSchoolName,
	searchSchools,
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
export function filterSchoolsOffline(q: SchoolQuery = {}, state?: string): SchoolRow[] {
	return matchSchoolName(cache.rowsOf(state), q);
}

/** Best schools of a geo (state, city, zip, county, neighborhood). Its state must be synced. */
export function searchSchoolsOffline(area: SchoolArea, q: SchoolQuery, size = 5): SchoolRow[] {
	return searchSchools(cache.rowsOf(area.state), area, q, size);
}
