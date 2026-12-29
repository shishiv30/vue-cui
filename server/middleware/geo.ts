// @ts-nocheck
import { initialGeoData } from '../../data/index.js';
import { buildFuseGeo } from '../../helpers/fuse.js';
import { geoType } from '../../helpers/geo.js';

export default async function (app) {
	try {
		// Check if Fuse instances are already initialized (from previous nodemon restart)
		const allInitialized =
			globalThis[geoType.state] &&
			globalThis[geoType.city] &&
			globalThis[geoType.county] &&
			globalThis[geoType.zipcode] &&
			globalThis[geoType.neighborhood];

		if (allInitialized) {
			return;
		}

		let data = await initialGeoData();
		if (!data) {
			console.error('Error initializing geo data');
			return;
		}
		buildFuseGeo({
			state: data.state,
			city: data.city,
			county: data.county,
			zipcode: data.zipcode,
			// address: data.address,
			neighborhood: data.neighborhood,
		});
	} catch (err) {
		console.error('Error init fuse geo:', err);
	}
}
