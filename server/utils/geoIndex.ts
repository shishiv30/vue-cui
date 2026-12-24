import {
	buildGeoIndex,
	buildGeoPacks,
	unpackGeoRows,
	type GeoIndex,
} from '../../helpers/geoQuery.js';
import { getGeoData } from '../../data/index.js';

let geoIndex: GeoIndex | null = null;

/** The server's search index, built once from the local geo data; null until that is loaded. */
export function getGeoIndex() {
	const data = getGeoData();
	if (!data) return null;
	geoIndex ||= buildGeoIndex(
		Object.entries(buildGeoPacks(data)).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
	return geoIndex;
}
