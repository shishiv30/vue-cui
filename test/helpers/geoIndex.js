import { initialGeoData, getGeoData } from '../../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../../helpers/geoQuery.ts';

/** The offline geo index the canvas parser uses, built from the local geo data. */
export async function loadGeoIndex() {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	return buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
}
