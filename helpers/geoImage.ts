import { getImgCdnUrl } from './url.js';
import { geoType, getCityPath, getCountyPath, getStatePath, getZipcodePath } from './geo.js';

/** One row of `data/geo-images.csv` (written by `scripts/sync-geo-images.mjs`). */
export type GeoImageRow = {
	path: string;
	/** Path under `client/assets/images`, for `getImgCdnUrl`. */
	file: string;
	width: string;
	height: string;
	author: string;
	license: string;
	license_url: string;
	source_url: string;
};

/**
 * Photo of a geo: its own (state, county, city), or its city's (zip, neighborhood,
 * address, school). No photo: city → county → state → null.
 * @param index - photo rows by geo path (`getGeoImages()`)
 * @param data - local geo data (`getGeoData()`)
 */
export function searchGeoImageByGeo(
	geo: any,
	index: Map<string, GeoImageRow>,
	data: any,
): GeoImageRow | null {
	if (!geo?.state) {
		return null;
	}
	const statePath = getStatePath(geo.state);
	const paths: string[] = [];
	if (geo.type === geoType.county) {
		paths.push(getCountyPath(geo.county, geo.state));
	} else if (geo.type !== geoType.state) {
		const zip =
			geo.type === geoType.zipcode
				? data?.zipcode?.find((z: any) => z.path === getZipcodePath(geo.zipcode, geo.state))
				: null;
		const cityName = zip?.city || geo.city;
		// `cityPath`: a renamed duplicate city (`ca/lakeside-kern`), not the bigger one of that name.
		const cityPath = geo.cityPath || (cityName ? getCityPath(cityName, geo.state) : '');
		if (cityPath) paths.push(cityPath);
		const countyName =
			data?.city?.find((c: any) => c.path === cityPath)?.county || zip?.county || geo.county;
		// By record, not by name: `Orleans Parish` and `Alexandria City` have `_county` paths.
		const county =
			countyName &&
			data?.county?.find(
				(c: any) =>
					c.state === geo.state.toUpperCase() &&
					(c.county === countyName || c.countyCode === countyName),
			);
		if (county) paths.push(county.path);
	}
	paths.push(statePath);
	for (const path of paths) {
		const row = index.get(path);
		if (row) return row;
	}
	return null;
}

/** Page data of a photo: url and credit (CC licenses ask for the author, source and license). */
export function toGeoPhoto(row: GeoImageRow, cdnHost: string) {
	return {
		src: getImgCdnUrl(cdnHost, row.file),
		credit: {
			author: row.author,
			href: row.source_url,
			license: row.license,
			licenseHref: row.license_url,
		},
	};
}
