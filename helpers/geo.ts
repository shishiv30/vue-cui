import type { Geo, GeoKind } from './types/geo.js';
import type { ListingAddress } from './types/listing';
export const stateDict = {
	AL: 'Alabama',
	AK: 'Alaska',
	AZ: 'Arizona',
	AR: 'Arkansas',
	CA: 'California',
	CO: 'Colorado',
	CT: 'Connecticut',
	DE: 'Delaware',
	FL: 'Florida',
	GA: 'Georgia',
	HI: 'Hawaii',
	ID: 'Idaho',
	IL: 'Illinois',
	IN: 'Indiana',
	IA: 'Iowa',
	KS: 'Kansas',
	KY: 'Kentucky',
	LA: 'Louisiana',
	ME: 'Maine',
	MD: 'Maryland',
	MA: 'Massachusetts',
	MI: 'Michigan',
	MN: 'Minnesota',
	MS: 'Mississippi',
	MO: 'Missouri',
	MT: 'Montana',
	NE: 'Nebraska',
	NV: 'Nevada',
	NH: 'New Hampshire',
	NJ: 'New Jersey',
	NM: 'New Mexico',
	NY: 'New York',
	NC: 'North Carolina',
	ND: 'North Dakota',
	OH: 'Ohio',
	OK: 'Oklahoma',
	OR: 'Oregon',
	PA: 'Pennsylvania',
	RI: 'Rhode Island',
	SC: 'South Carolina',
	SD: 'South Dakota',
	TN: 'Tennessee',
	TX: 'Texas',
	UT: 'Utah',
	VT: 'Vermont',
	VA: 'Virginia',
	WA: 'Washington',
	WV: 'West Virginia',
	WI: 'Wisconsin',
	WY: 'Wyoming',
	DC: 'District of Columbia',
	AS: 'American Samoa',
	GU: 'Guam',
	MP: 'Northern Mariana Islands',
	PR: 'Puerto Rico',
	VI: 'U.S. Virgin Islands',
};

export function isValidStateCode(stateCode: any) {
	return stateCode && typeof stateCode === 'string' && stateCode.toUpperCase() in stateDict;
}

export function getStateFullName(stateCode: any) {
	if (!isValidStateCode(stateCode)) {
		return null;
	}
	return (stateDict as Record<string, string>)[stateCode.toUpperCase()];
}

export function getAllStateCodes() {
	return Object.keys(stateDict);
}

export const geoType = {
	state: 'state',
	city: 'city',
	county: 'county',
	zipcode: 'zipcode',
	address: 'address',
	neighborhood: 'neighborhood',
	school: 'school',
};

/**
 * Upstream ids for a page geo from local data only (no upstream call):
 * `{ cityId, countyId, zipcode, nbhdId, geo }` (missing id → 0; `geo` = the page geo with local
 * city / county / neighborhood names and path). City, zip and neighborhood pages only; a
 * neighborhood not in the data falls back to its city. Null when the geo is not in the data.
 * Contract: docs/api/geoarea-ids.md.
 * @param geo - page geo from `getGeoByPath`
 * @param data - local geo data (`getGeoData()`)
 */
export function searchGeoIdsByGeo(geo: any, data: any) {
	const isNbhd = geo?.type === geoType.neighborhood;
	const isZip = geo?.type === geoType.zipcode;
	if (!geo?.state || !data || !(isNbhd || isZip || geo.type === geoType.city)) {
		return null;
	}
	const place = searchCenterByGeo(geo, data);
	if (!place) {
		return null;
	}
	const nbhdPath = isNbhd ? getNeighborhoodPath(geo.neighborhood, geo.city, geo.state) : '';
	const nbhd = (isNbhd && getRecordsByPath(data.neighborhood)?.get(nbhdPath)) || null;
	const ids = { ...place, ...nbhd };
	const named: Record<string, any> = { ...geo, state: geo.state.toUpperCase() };
	named.city = ids.city || named.city;
	named.county = place.county || named.county;
	if (nbhd?.neighborhood) {
		named.neighborhood = nbhd.neighborhood;
	}
	named.path = getPathByGeo(named) || undefined;
	return {
		cityId: Number(ids.cityId) || 0,
		countyId: Number(ids.countyId) || 0,
		zipcode: isZip ? String(place.zipcode || '') || 0 : 0,
		nbhdId: Number(nbhd?.nbhdId) || 0,
		geo: named,
	};
}

/** A boundary key part: `St. Louis` → `st-louis`. Other names keep the keys their files have. */
export const boundarySlug = (text: any) =>
	foldGeoText(text || '')
		.replace(/[.'’()]/g, '')
		.trim()
		.replace(/\s+/g, '-');

/**
 * Boundary lookup key for a page geo (docs/api/geo-boundary.md), or null when a part is missing.
 * City and neighborhood need `geo.county` (pass the geo from `searchGeoIdsByGeo`).
 */
/** Keys the boundary route and files accept (no `/`, `.` or `..`, so safe as file names). */
export const BOUNDARY_KEY_RE = /^[a-z0-9-]{3,160}$/;

/** True for a boundary body: non-empty `string[]` of encoded polylines. */
export function isBoundaryRings(raw: unknown): raw is string[] {
	return Array.isArray(raw) && raw.length > 0 && raw.every((ring) => typeof ring === 'string');
}

export function getBoundaryKey(geo: any): string | null {
	const state = boundarySlug(geo?.state);
	if (!state) {
		return null;
	}
	const county = boundarySlug(geo.county);
	const countyFull = county && !county.endsWith('-county') ? `${county}-county` : county;
	let parts: string[] = [];
	if (geo.type === geoType.state) {
		parts = ['state'];
	} else if (geo.type === geoType.county) {
		parts = ['county', countyFull];
	} else if (geo.type === geoType.zipcode) {
		parts = ['zipcode', boundarySlug(geo.zipcode)];
		return parts[1] ? `${parts.join('-')}` : null;
	} else if (geo.type === geoType.city) {
		parts = ['city', boundarySlug(geo.city), county];
	} else if (geo.type === geoType.neighborhood) {
		parts = ['neighborhood', boundarySlug(geo.neighborhood), boundarySlug(geo.city), county];
	} else {
		return null;
	}
	return parts.every(Boolean) ? [...parts, state].join('-') : null;
}

export const KM_PER_MILE = 1.609344;
const EARTH_RADIUS_M = 6371000;

type LatLng = { lat: number | string; lng: number | string };

/** Meters between two points (haversine); NaN when a coordinate is missing. */
export function metersBetween(a: LatLng, b: LatLng): number {
	const [la1, lo1, la2, lo2] = [a.lat, a.lng, b.lat, b.lng].map((v) =>
		v === '' ? NaN : Number(v),
	);
	const rad = Math.PI / 180;
	const h =
		Math.sin(((la2 - la1) * rad) / 2) ** 2 +
		Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(((lo2 - lo1) * rad) / 2) ** 2;
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const milesBetween = (a: LatLng, b: LatLng) => metersBetween(a, b) / 1000 / KM_PER_MILE;

/** Rough planar distance in degrees between two `{ lat, lng }` (equirectangular; sorting only). */
export function geoDistance(a: any, b: any) {
	const dLat = Number(a.lat) - Number(b.lat);
	const dLng = (Number(a.lng) - Number(b.lng)) * Math.cos((Number(a.lat) * Math.PI) / 180);
	return Math.sqrt(dLat * dLat + dLng * dLng);
}

/**
 * Nearby cities by geo info + filter (no id, no upstream call): cities within `radius` degrees
 * of `center` (a geo object with lat / lng), closest first, without the center's own city and
 * without duplicate names (one name can exist in two counties).
 * @param center - local geo record with `lat`, `lng`, `city`
 * @param cities - local city geo list (`getGeoData().city`)
 */
export function getNearbyCityLinks(
	center: any,
	cities: any,
	basePath: string,
	{ max = 12, radius = 0.5 } = {},
) {
	if (!center || !Array.isArray(cities)) {
		return [];
	}
	const seen = new Set([String(center.city || '').toLowerCase()]);
	return cities
		.map((city: any) => ({ city, distance: geoDistance(center, city) }))
		.filter((item: any) => item.distance <= radius && item.city.city && item.city.path)
		.sort((a: any, b: any) => a.distance - b.distance)
		.filter(({ city }: any) => {
			const key = city.city.toLowerCase();
			if (seen.has(key)) {
				return false;
			}
			seen.add(key);
			return true;
		})
		.slice(0, max)
		.map(({ city }: any) => ({ href: `${basePath}/${city.path}`, text: city.city }));
}

/**
 * Local geo record (with lat / lng) for a page geo: the zip itself on a zip page, else its city
 * (a neighborhood uses its city). Null when not in the local data.
 */
export function searchCenterByGeo(geo: any, data: any) {
	const isZip = geo?.type === geoType.zipcode;
	if (!geo?.state || !(isZip || geo.city)) {
		return null;
	}
	const path = isZip ? getZipcodePath(geo.zipcode, geo.state) : getCityPath(geo.city, geo.state);
	return searchGeoByPath(path, data);
}

/**
 * The zipcode of a geo path in the local data: the zip itself on a zip path, else the zip of the
 * city or neighborhood that is nearest to its center. Null when the data has none.
 */
export function searchZipcodeByPath(path: string, data: any): string | null {
	const geo = getGeoByPath(path);
	if (!geo) return null;
	const record = searchGeoByPath(path, data) ?? searchCenterByGeo(geo, data);
	if (!record) return null;
	if (record.zipcode) return record.zipcode;
	const near = (data.zipcode ?? [])
		.filter((zip: any) => record.zips?.includes(zip.zipcode))
		.map((zip: any) => ({ zipcode: zip.zipcode, away: metersBetween(record, zip) }))
		.sort((a: any, b: any) => a.away - b.away);
	return near[0]?.zipcode ?? null;
}

/** Geo types with a native schools input upstream (top-rated by geo; docs/api/geo-sections.md). */
export const SCHOOLS_GEO_TYPES = [geoType.city, geoType.zipcode, geoType.neighborhood];
/** Geo types the market upstream supports. */
export const MARKET_GEO_TYPES = [
	geoType.city,
	geoType.zipcode,
	geoType.county,
	geoType.neighborhood,
];

/**
 * Local geo record (state, county, city, neighborhood or zipcode) whose `path` matches, or null.
 * Records carry `lat` / `lng` (the geo's default point) and the upstream ids (`data/index.js`).
 */
export function searchGeoByPath(path: string, data: any) {
	if (!path || !data) {
		return null;
	}
	for (const key of ['city', 'zipcode', 'neighborhood', 'county', 'state']) {
		const found = getRecordsByPath(data[key])?.get(path);
		if (found) {
			return found;
		}
	}
	return null;
}

const pathIndexes = new WeakMap<any[], { size: number; records: Map<string, any> }>();

/**
 * A list's records by `path` (the first of each), built on first use. Kept per list: a replaced or
 * grown list is read again.
 */
function getRecordsByPath(list: any): Map<string, any> | null {
	if (!Array.isArray(list)) {
		return null;
	}
	let index = pathIndexes.get(list);
	if (index?.size !== list.length) {
		const records = new Map<string, any>();
		for (const item of list) {
			if (!records.has(item.path)) records.set(item.path, item);
		}
		index = { size: list.length, records };
		pathIndexes.set(list, index);
	}
	return index.records;
}

export function getGeoCityByCityState(city: any, state: any) {
	let cityPath = getCityPath(city, state);
	if (cityPath) {
		return getGeoByPath(cityPath);
	}
	return null;
}

export function getGeoByPath(_path: any) {
	let path = _path.replace(/^\//, '').replace(/\/$/, '');
	let segments = path.split('/');
	let geo: Record<string, any> = {};
	if (isValidStateCode(segments[0])) {
		geo.state = segments[0].toUpperCase();
	} else {
		return null;
	}

	if (!segments[1]) {
		geo.type = geoType.state;
		return geo;
	}

	if (segments[1].endsWith('_county')) {
		geo.type = geoType.county;
		// Remove _county from the end of the string and convert hyphens to spaces
		geo.county = segments[1].replace(/_county$/i, '').replace(/-/g, ' ');
		return geo;
	} else if (segments[1].match(/^\d{5}$/)) {
		geo.type = geoType.zipcode;
		geo.zipcode = segments[1];
		return geo;
	}

	// For city names, convert hyphens to spaces
	geo.city = segments[1].replace(/-/g, ' ');

	if (!segments[2]) {
		geo.type = geoType.city;
		return geo;
	}

	if (segments[2].endsWith('_address')) {
		geo.type = geoType.address;
		geo.address = segments[2].replace(/_address$/i, '').replace(/-/g, ' ');
		return geo;
	} else if (segments[2].endsWith('_neighborhood')) {
		geo.type = geoType.neighborhood;
		geo.neighborhood = segments[2].replace(/_neighborhood$/i, '').replace(/-/g, ' ');
		return geo;
	} else if (segments[2].endsWith('_school')) {
		geo.type = geoType.school;
		geo.schoolId = segments[2].replace(/_school$/i, '');
		return geo;
	}

	geo.type = geoType.city;
	return geo;
}

/** Accents folded and lowercased (`Cañon` → `canon`): shared by path slugs and search text. */
export function foldGeoText(text: any) {
	return String(text ?? '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
}

/**
 * One URL-safe path segment from a name: accents folded, `.` `'` `(` `)` dropped,
 * anything else outside a-z0-9 becomes `-` (`St. Louis` → `st-louis`).
 */
export function geoSlug(name: any) {
	return foldGeoText(name)
		.replace(/[.'’()]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** Old geo path → clean path (`mo/st.-louis` → `mo/st-louis`). Keeps `_address` segments. */
export function cleanGeoPath(path: string) {
	return String(path || '')
		.split('/')
		.map((segment) => {
			if (!segment || segment.endsWith('_address')) return segment;
			let text = segment;
			try {
				text = decodeURIComponent(segment);
			} catch {
				// malformed escape: clean the raw text
			}
			const match = text.match(/^(.*?)(_county|_neighborhood|_school)?$/);
			return geoSlug(match?.[1]) + (match?.[2] || '');
		})
		.join('/');
}

export function getStatePath(state: any) {
	let stateCode = state.toLowerCase();
	return stateCode;
}

/**
 * The only upstream names whose ` City` is not part of our city name (`New York City` is New York).
 * Every other `... City` is the name (`Oklahoma City`). A short static list, so the browser needs no
 * geo data; test/cityName.test.js checks it against the city list.
 */
export const CITY_SUFFIX_NAMES = [
	'fl/everglades-city',
	'ny/new-york-city',
	'oh/west-carrollton-city',
	'ut/heber-city',
	'ut/marriott-slaterville-city',
	'ut/west-haven-city',
	'wa/moxee-city',
];

export function getCityPath(city: any, state: any) {
	let stateCode = state.toLowerCase();
	let path = `${stateCode}/${geoSlug(city.trim())}`;
	return CITY_SUFFIX_NAMES.includes(path) ? path.replace(/-city$/, '') : path;
}

/**
 * The city name of a path written when ` City` was always dropped (`ok/oklahoma`): `Oklahoma City`
 * when the data has no city of the short name. Any other name comes back as it is.
 */
export function searchCityNameByPath(city: string, state: string, data: any): string {
	const path = getCityPath(city, state);
	const records = getRecordsByPath(data?.city);
	if (!records || records.has(path)) {
		return city;
	}
	return records.get(`${path}-city`)?.city || city;
}

export function getCountyPath(county: any, state: any) {
	let stateCode = state.toLowerCase();
	// Remove "County" suffix if present and trim whitespace
	let countyName = county.replace(/\s+county$/i, '').trim();
	let countyCode = geoSlug(countyName);
	return `${stateCode}/${countyCode}_county`;
}

export function getZipcodePath(zipcode: any, state: any) {
	let stateCode = state.toLowerCase();
	return `${stateCode}/${zipcode}`;
}

function getAddressPath(address: any, city: any, state: any) {
	return `${getCityPath(city, state)}/${geoSlug(address)}_address`;
}

export function getSchoolPath(schoolId: any, city: any, state: any) {
	return `${getCityPath(city, state)}/${schoolId}_school`;
}

export function getNeighborhoodPath(neighborhood: any, city: any, state: any) {
	return `${getCityPath(city, state)}/${geoSlug(neighborhood)}_neighborhood`;
}

export function getPathByGeo(geo: any) {
	if (geo.type === geoType.state) {
		return getStatePath(geo.state);
	} else if (geo.type === geoType.city) {
		return getCityPath(geo.city, geo.state);
	} else if (geo.type === geoType.county) {
		return getCountyPath(geo.county, geo.state);
	} else if (geo.type === geoType.zipcode) {
		return getZipcodePath(geo.zipcode, geo.state);
	} else if (geo.type === geoType.neighborhood) {
		return getNeighborhoodPath(geo.neighborhood, geo.city, geo.state);
	} else if (geo.type === geoType.address) {
		return getAddressPath(geo.address, geo.city, geo.state);
	} else if (geo.type === geoType.school) {
		return getSchoolPath(geo.schoolId, geo.city, geo.state);
	}
	return null;
}

export function getStatesForSitemap(basePath: any) {
	const codes = getAllStateCodes();
	return codes.map((code) => ({
		href: `${basePath}/${getStatePath(code)}`,
		text: getStateFullName(code) || code,
	}));
}

/**
 * Returns all counties for a state as sitemap links.
 * @param {string} stateCode - State code (e.g. 'CA')
 * @param {string} basePath - Base path (e.g. '/property/sitemap'), no trailing slash
 * @param {Array} countiesData - Array of county data from geo cache
 * @returns {{ href: string, text: string }[]}
 */
// Sitemap link row: the name goes to the search; `extra` is "(N cities)" / "(N zips)" to the sitemap.
export type SitemapLink = { href: string; text: string; extra?: { href: string; text: string } };

const countyKeyOf = (county: any) =>
	String(county || '')
		.replace(/\s+County$/i, '')
		.trim()
		.toLowerCase();

export function getCountiesForSitemap(
	stateCode: any,
	basePath: any,
	countiesData: any,
	citiesData?: any,
	searchBase = '/property',
): SitemapLink[] {
	if (!stateCode || !countiesData || !Array.isArray(countiesData)) {
		return [];
	}
	const path = (basePath || '').replace(/\/$/, '');
	const stateUpper = stateCode.toUpperCase();
	const search = searchBase.replace(/\/$/, '');
	// Cities per county, to show "(N cities)"; no cities, no extra link.
	const cityCount = new Map<string, Set<string>>();
	(Array.isArray(citiesData) ? citiesData : []).forEach((c: any) => {
		if (c.state !== stateUpper || !c.city) {
			return;
		}
		const key = countyKeyOf(c.county);
		cityCount.set(key, (cityCount.get(key) || new Set()).add(String(c.city).toLowerCase()));
	});
	const counties = new Map();
	countiesData
		.filter((c) => c.state === stateUpper)
		.forEach((c) => {
			// Use countyCode (short name like "Los Angeles") for path generation
			// county is full name (like "Los Angeles County") for display
			const countyCode = c.countyCode || c.county?.replace(/\s+County$/i, '').trim();
			const countyName = c.county || countyCode || '';
			if (!countyName) {
				return;
			}
			const sitemapHref = `${path}/${getCountyPath(countyCode, stateUpper)}`;
			if (!counties.has(sitemapHref)) {
				const total = cityCount.get(countyKeyOf(countyCode))?.size || 0;
				counties.set(sitemapHref, {
					href: `${search}/${getCountyPath(countyCode, stateUpper)}`,
					text: countyName,
					...(total
						? {
								extra: { href: sitemapHref, text: `(${total} ${total === 1 ? 'city' : 'cities'})` },
							}
						: {}),
				});
			}
		});
	return Array.from(counties.values());
}

/**
 * Returns all cities for a county as sitemap links.
 * @param {string} countyName - County name (e.g. 'Los Angeles')
 * @param {string} stateCode - State code (e.g. 'CA')
 * @param {string} basePath - Base path (e.g. '/property/sitemap'), no trailing slash
 * @param {Array} citiesData - Array of city data from geo cache
 * @returns {{ href: string, text: string }[]}
 */
export function getCitiesForSitemap(
	countyName: any,
	stateCode: any,
	basePath: any,
	citiesData: any,
	zipcodesData?: any,
	searchBase = '/property',
): SitemapLink[] {
	if (!countyName || !stateCode || !citiesData || !Array.isArray(citiesData)) {
		return [];
	}
	const path = (basePath || '').replace(/\/$/, '');
	const stateUpper = stateCode.toUpperCase();

	const countyKey = countyName
		?.trim()
		?.replace(/\s+County$/i, '')
		.trim();
	const countyMatch = RegExp(`^${countyKey}`, 'i');
	const search = searchBase.replace(/\/$/, '');
	// Zipcodes per city, to show "(N zips)"; no zips, no extra link.
	const zipCount = new Map<string, Set<string>>();
	(Array.isArray(zipcodesData) ? zipcodesData : []).forEach((z: any) => {
		if (z.state !== stateUpper || !z.city || !z.zipcode) {
			return;
		}
		const key = String(z.city).toLowerCase();
		zipCount.set(key, (zipCount.get(key) || new Set()).add(String(z.zipcode)));
	});

	const cities = new Map();
	citiesData
		.filter((c) => {
			return c.state === stateUpper && countyMatch.test(c.county);
		})
		.forEach((c) => {
			if (!c.city) {
				return;
			}
			const sitemapHref = `${path}/${getCityPath(c.city, stateUpper)}`;
			if (!cities.has(sitemapHref)) {
				const total = zipCount.get(String(c.city).toLowerCase())?.size || 0;
				cities.set(sitemapHref, {
					href: `${search}/${getCityPath(c.city, stateUpper)}`,
					text: c.city,
					...(total
						? { extra: { href: sitemapHref, text: `(${total} ${total === 1 ? 'zip' : 'zips'})` } }
						: {}),
				});
			}
		});
	return Array.from(cities.values());
}

/**
 * Returns all zipcodes for a city as sitemap links.
 * @param {string} cityName - City name (e.g. 'Los Angeles')
 * @param {string} stateCode - State code (e.g. 'CA')
 * @param {string} basePath - Base path (e.g. '/property/sitemap'), no trailing slash
 * @param {Array} zipcodesData - Array of zipcode data from geo cache
 * @returns {{ href: string, text: string }[]}
 */
export function getZipcodesForSitemap(
	cityName: any,
	stateCode: any,
	basePath: any,
	zipcodesData: any,
) {
	if (!cityName || !stateCode || !zipcodesData || !Array.isArray(zipcodesData)) {
		return [];
	}
	const path = (basePath || '').replace(/\/$/, '');
	const stateUpper = stateCode.toUpperCase();
	const cityKey = cityName.trim();
	const cityMatch = RegExp(`^${cityKey}$`, 'i');
	const zipcodes = new Map();
	zipcodesData
		.filter((z) => z.state === stateUpper && cityMatch.test(z.city))
		.forEach((z) => {
			if (!z.zipcode) {
				return;
			}
			const href = `${path}/${getZipcodePath(z.zipcode, stateUpper)}`;
			if (!zipcodes.has(href)) {
				zipcodes.set(href, {
					href,
					text: z.zipcode,
				});
			}
		});
	return Array.from(zipcodes.values());
}

export function getBreadcrumbByGeo(geo: any, _path: any) {
	let path = _path || '';
	let data = [
		{
			text: 'Home',
			href: path,
		},
	];

	if (geo) {
		if (geo.state) {
			data.push({
				text: geo.state,
				href: `${path}/${getStatePath(geo.state)}`,
			});
		}
		if (geo.county) {
			data.push({
				text: geo.county,
				href: `${path}/${getCountyPath(geo.county, geo.state)}`,
			});
		}
		if (geo.city) {
			data.push({
				text: geo.city,
				href: `${path}/${getCityPath(geo.city, geo.state)}`,
			});
		}
		if (geo.neighborhood) {
			data.push({
				text: geo.neighborhood,
				href: `${path}/${getNeighborhoodPath(geo.neighborhood, geo.city, geo.state)}`,
			});
		}
		if (geo.schoolId) {
			data.push({
				text: geo.schoolName || geo.schoolId,
				href: `${path}/${getSchoolPath(geo.schoolId, geo.city, geo.state)}`,
			});
		}
		if (geo.zipcode) {
			data.push({
				text: geo.zipcode,
				href: `${path}/${getZipcodePath(geo.zipcode, geo.state)}`,
			});
		}
	}
	return {
		links: data,
	};
}

/**
 * Search-page breadcrumb from local geo data only (no upstream call): Home → state → county →
 * city → neighborhood / zip, real display names, links under `/property`. The current item has no
 * href. A geo not in the data keeps Home + state. For a listing page pass the listing geo
 * (`mapAddressToGeo`) and the address as `lastText`.
 * @param geo - page geo (`getGeoByPath`) or listing geo
 * @param data - local geo data (`getGeoData()`)
 * @param lastText - current item text (listing address); default: the last geo item
 */
export function getPropertyBreadcrumb(geo: any, data: any, lastText?: string) {
	if (!geo?.state) {
		return null;
	}
	const state = String(geo.state).toUpperCase();
	let named: Record<string, any> = { state };
	if (geo.type === geoType.county && geo.county) {
		named.county = titleCase(String(geo.county).replace(/\s+county$/i, '')) + ' County';
	} else {
		const listing = geo.type === geoType.address;
		const key = listing ? { ...geo, type: geoType.city } : geo;
		const ids = listing ? searchGeoIdsByGeo(key, data) : searchGeoIdsByGeo(geo, data);
		if (ids?.geo) {
			named = { ...ids.geo, state };
			// A listing keeps its own zip; a city page has none.
			if (listing && geo.zipcode) {
				named.zipcode = geo.zipcode;
			}
		}
	}
	const links: { text: string; href?: string }[] = getBreadcrumbByGeo(named, '/property').links;
	links[0].href = '/';
	const items = links.map((link) => ({ ...link }));
	if (lastText) {
		items.push({ text: lastText });
	} else {
		delete items[items.length - 1].href;
	}
	return { links: items };
}

/**
 * The one page geo (`Geo`, helpers/types/geo.ts) from a raw geo: `getGeoByPath`, a local record
 * (`searchGeoByPath`), a listing geo (`mapAddressToGeo`) or `searchGeoIdsByGeo().geo`. With local `data`,
 * city / zip / neighborhood pages get their upstream display names. Null without a state.
 */
export function toPageGeo(raw: any, data?: any): Geo | null {
	if (!raw?.state) {
		return null;
	}
	const named = (data && searchGeoIdsByGeo(raw, data)?.geo) || raw;
	const geo: Record<string, any> = { type: named.type, state: String(named.state).toUpperCase() };
	for (const key of [
		'county',
		'city',
		'zipcode',
		'neighborhood',
		'address',
		'schoolId',
		'schoolName',
		'name',
	]) {
		if (named[key]) {
			geo[key] = named[key];
		}
	}
	for (const key of ['lat', 'lng']) {
		if (typeof named[key] === 'number') {
			geo[key] = named[key];
		}
	}
	geo.path = getPathByGeo(geo) || '';
	return geo as Geo;
}

/** "SOUTHEAST austin" → "Southeast Austin". */
export function titleCase(text: string) {
	return String(text || '')
		.toLowerCase()
		.replace(/(^|[\s-])\w/g, (c) => c.toUpperCase());
}

/**
 * Place name for page headings and titles, by geo type: "Austin, TX", "Austin, TX 78744",
 * "Southeast Austin, Austin, TX", "Travis County, TX", "Texas". Slug names (from the path)
 * are title-cased; upstream names are kept.
 */
export function getGeoPlaceName(geo: any) {
	if (!geo?.state) {
		return '';
	}
	const city = geo.city ? titleCase(geo.city) : '';
	const cityState = city ? `${city}, ${geo.state}` : geo.state;
	if (geo.type === geoType.neighborhood && geo.neighborhood) {
		return `${titleCase(geo.neighborhood)}, ${cityState}`;
	}
	if (geo.type === geoType.zipcode && geo.zipcode) {
		return `${cityState} ${geo.zipcode}`;
	}
	if (geo.type === geoType.county && geo.county) {
		const county = titleCase(geo.county);
		return `${/ county$/i.test(county) ? county : `${county} County`}, ${geo.state}`;
	}
	if (geo.type === geoType.city && city) {
		return cityState;
	}
	return getStateFullName(geo.state) || geo.state;
}

/**
 * Short geo label, "Austin, TX": the geo's own name (by type) and its state. The header search box
 * and its suggestions share it. Lowercase names (read from a url) are title-cased.
 */
export function getLabelByGeo(geo: any): string {
	const own = geo?.[geo.type] || (geo?.type === geoType.school ? geo.schoolName : '');
	const name = own && own === String(own).toLowerCase() ? titleCase(own) : own;
	return [...new Set([name, geo?.state].filter(Boolean))].join(', ');
}

export function getGeoDisplayText(geo: any) {
	if (!geo) {
		return '';
	}

	if (geo.type === geoType.school && geo.schoolId) {
		const label = geo.schoolName || geo.schoolId;
		return `${label}, ${geo.city}, ${geo.state}`;
	} else if (geo.address) {
		const stateZip = [geo.state, geo.zipcode].filter(Boolean).join(' ').trim();
		const locality = [geo.city, geo.county, stateZip].filter(Boolean).join(', ');
		if (locality) {
			return `${geo.address}, ${locality}`;
		}
		return String(geo.address);
	} else if (geo.neighborhood) {
		if (geo.city.includes(geo.neighborhood)) {
			return `${geo.neighborhood}, ${geo.state}`;
		}
		return `${geo.neighborhood} ${geo.city}, ${geo.state}`;
	} else if (geo.city) {
		return `${geo.city}, ${geo.state}`;
	} else if (geo.county) {
		return `${geo.county}, ${geo.state}`;
	} else if (geo.zipcode) {
		return `${geo.zipcode} ${geo.state}`;
	} else if (geo.state) {
		return `${geo.state}`;
	}

	return '';
}

/** A source row with a street position: school rows fit as they are. */
export type AddressRow = {
	street?: string;
	city?: string;
	state?: string;
	zip?: string;
	lat?: number | string;
	lng?: number | string;
	name?: string;
};

/**
 * Row → `address` geo. No street: the zip geo, else the city geo, at the row's point (no `name`,
 * which belongs to the address). Null without a state and a zip or city. Nothing is invented.
 */
export function toAddressGeo(row: AddressRow): Geo | null {
	const state = String(row.state ?? '')
		.trim()
		.toUpperCase();
	const city = String(row.city ?? '').trim();
	const zip = String(row.zip ?? '').trim();
	const street = String(row.street ?? '').trim();
	const lat = toCoord(row.lat);
	const lng = toCoord(row.lng);
	const point = lat === undefined || lng === undefined ? {} : { lat, lng };
	const base = { state, ...(city && { city }), ...(zip && { zipcode: zip }), ...point };
	if (!state) {
		return null;
	}
	if (city && geoSlug(street)) {
		return toPageGeo({ ...base, type: geoType.address, address: street, name: row.name });
	}
	const zipcode = zip.match(/^\d{5}/)?.[0];
	if (zipcode) {
		return toPageGeo({ ...base, type: geoType.zipcode, zipcode });
	}
	return city ? toPageGeo({ ...base, type: geoType.city, zipcode: '' }) : null;
}

const toCoord = (value: unknown) =>
	value == null || value === '' || !isFinite(Number(value)) ? undefined : Number(value);

/** How high a geo kind is; `searchParentByGeo` only goes up, so zip and neighborhood are not parents of each other. */
const GEO_RANK: Record<GeoKind, number> = {
	address: 0,
	school: 0,
	zipcode: 1,
	neighborhood: 1,
	city: 2,
	county: 3,
	state: 4,
};

/** City record by name (`salt lake` from a path → `Salt Lake City`); the county picks between twins. */
function searchCityByName(data: any, state: string, name: string, county?: string) {
	const inState = data?.city?.filter((item: any) => item.state === state) ?? [];
	const named = (want: string) => inState.filter((item: any) => geoSlug(item.city) === want);
	let found = named(geoSlug(name));
	if (!found.length) {
		found = named(`${geoSlug(name)}-city`);
	}
	return (
		found.find((item: any) => county && countyKeyOf(item.county) === countyKeyOf(county)) ||
		found[0]
	);
}

/** County record by upstream id, else by name; a short name means the county, not the city. */
function searchCountyByName(data: any, state: string, name?: string, id?: number) {
	const inState = data?.county?.filter((item: any) => item.state === state) ?? [];
	const byId = id && inState.find((item: any) => item.countyId === id);
	if (byId || !name) {
		return byId || undefined;
	}
	const want = geoSlug(name);
	const short = inState.filter((item: any) => geoSlug(item.countyCode) === want);
	return (
		inState.find((item: any) => geoSlug(item.county) === want) ||
		short.find((item: any) => !/ city$/i.test(item.county)) ||
		short[0]
	);
}

/**
 * The parent of `geo` of that kind, or null (also for the same or a lower kind). Names come from
 * the geo's own fields, then from `data` (`getGeoData()`), which also gives the parent's position.
 * The city is the geo's own, not the zip's main city.
 */
export function searchParentByGeo(
	geo: Geo | null | undefined,
	kind: GeoKind,
	data?: any,
): Geo | null {
	if (!geo?.state || !(GEO_RANK[kind] > GEO_RANK[geo.type])) {
		return null;
	}
	const state = geo.state.toUpperCase();
	const zip =
		geo.zipcode &&
		data?.zipcode?.find((item: any) => item.state === state && item.zipcode === geo.zipcode);
	const cityName: string | undefined = geo.city || zip?.city;
	const city = cityName
		? searchCityByName(data, state, cityName, geo.county || zip?.county)
		: undefined;
	// GEO-03: a name still missing here is read from the boundaries holding `geo.lat` / `geo.lng`.
	const countyName: string | undefined = geo.county || zip?.county || city?.county;
	const county = searchCountyByName(
		data,
		state,
		countyName,
		geo.county ? undefined : zip?.countyId,
	);

	let record: any;
	let fields: Record<string, any> | null = null;
	if (kind === geoType.state) {
		record = data?.state?.find((item: any) => item.state === state);
		fields = {};
	} else if (kind === geoType.county && countyName) {
		record = county;
		fields = { county: county?.county || countyName };
	} else if (kind === geoType.city && cityName) {
		record = city;
		fields = { city: city?.city || cityName, county: city?.county || geo.county };
	} else if (kind === geoType.zipcode && geo.zipcode) {
		record = zip;
		const zipCounty = zip && searchCountyByName(data, state, zip.county, zip.countyId)?.county;
		fields = { zipcode: geo.zipcode, city: cityName, county: zipCounty || geo.county };
	} else if (kind === geoType.neighborhood && geo.neighborhood && cityName) {
		const path = getNeighborhoodPath(geo.neighborhood, city?.city || cityName, state);
		record = data?.neighborhood?.find((item: any) => item.path === path);
		fields = {
			neighborhood: record?.neighborhood || geo.neighborhood,
			city: record?.city || city?.city || cityName,
			county: city?.county || geo.county,
		};
	}
	if (!fields) {
		return null;
	}
	const parent = toPageGeo({
		...fields,
		type: kind,
		state,
		name: record?.name,
		lat: toCoord(record?.lat),
		lng: toCoord(record?.lng),
	});
	// A renamed twin city has its own path (`ca/lakeside-kern`), not one built from the city name.
	return parent && record?.path ? { ...parent, path: record.path } : parent;
}

/**
 * Build UI geo model from a listing address (`ListingAddress`).
 * @returns {object|null}
 */
export function mapAddressToGeo(address: ListingAddress | null | undefined) {
	if (!address || typeof address !== 'object') {
		return null;
	}
	const state = String(address.state ?? '')
		.trim()
		.toUpperCase();
	if (!state) {
		return null;
	}
	const city = String(address.city ?? '').trim();
	const county = String(address.county ?? '').trim();
	const zipcode = String(address.zipcode ?? '').trim();
	const street = String(address.street ?? '').trim();
	const geo: Record<string, any> = { state };
	if (city) {
		geo.city = city;
	}
	if (county) {
		geo.county = county;
	}
	if (zipcode) {
		geo.zipcode = zipcode;
	}
	// Pin position for the search map (DS-18).
	const lat = Number(address.lat);
	const lng = Number(address.lng);
	if (address.lat != null && address.lng != null && isFinite(lat) && isFinite(lng)) {
		geo.lat = lat;
		geo.lng = lng;
	}
	if (street && city) {
		const { lat, lng } = geo;
		const found = toAddressGeo({ street, city, state, zip: zipcode, lat, lng });
		return { ...(county && { county }), ...found };
	}
	if (city) {
		geo.type = geoType.city;
	} else {
		geo.type = geoType.state;
	}
	const path = getPathByGeo(geo);
	if (path) {
		geo.path = path;
	}
	return geo;
}

/**
 * Maps our geo paths to SOA API format
 * Our format: tx/round-rock, tx/williamson_county, tx/78664, tx/round-rock/old-town_neighborhood
 * SOA format: round-rock-ca/, ca/, ca/95121/, round-rock-ca/central-san-jose/, santa-clara-county-ca/
 */
const pathMappings = {
	city: (city: any, state: any) =>
		`${city.toLowerCase().replace(/\s+/g, '-')}-${state.toLowerCase()}/`,
	state: (state: any) => `${state.toLowerCase()}/`,
	zipcode: (zipcode: any, state: any) => `${state.toLowerCase()}/${zipcode}/`,
	neighborhood: (city: any, neighborhood: any, state: any) =>
		`${city.toLowerCase().replace(/\s+/g, '-')}-${state.toLowerCase()}/${neighborhood
			.toLowerCase()
			.replace(/\s+/g, '-')}/`,
	county: (county: any, state: any) => {
		// Remove 'county' if it exists in the name and add it back in the correct format
		const cleanName = county
			.toLowerCase()
			.replace(/\s+/g, '-')
			.replace(/-county$/, '');
		return `${cleanName}-county-${state.toLowerCase()}/`;
	},
};

export function mapGeoToSOAPath(geo: any) {
	// Auto-detect geo type based on geo properties
	// Priority order: zipcode > neighborhood > city > county > state

	if (geo.zipcode) {
		return pathMappings.zipcode(geo.zipcode, geo.state);
	}

	if (geo.neighborhood) {
		return pathMappings.neighborhood(geo.city, geo.neighborhood, geo.state);
	}

	if (geo.city) {
		return pathMappings.city(geo.city, geo.state);
	}

	if (geo.county) {
		return pathMappings.county(geo.county, geo.state);
	}

	if (geo.state) {
		return pathMappings.state(geo.state);
	}

	throw new Error(
		'No valid geo data provided. Must include at least state, or city, county, zipcode, or neighborhood with state.',
	);
}
