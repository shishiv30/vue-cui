import { formatFilter, parseFilter, queryByFields, type FilterField } from './filterFormat';
import { titleCase } from './geo';
import { parseMapCoords } from './url';
/**
 * Property listing query string ↔ SOA nearby-search filter fields.
 * URL enums are lowercase. SOA enums are uppercase. The query format itself: filterFormat.ts.
 */

const invert = (table: Record<string, string>): Record<string, string> =>
	Object.fromEntries(Object.entries(table).map(([key, value]) => [value, key]));

/**
 * URL property type → SOA `propertyTypes` enum (nearbysearch/v2, checked on live Austin data).
 * SOA has no SINGLE_FAMILY or TOWNHOUSE: either one fails the whole search. Townhouses are
 * listed as CONDO ("Condo/Townhouse"), so `townhouse` is read as condo.
 */
const PROPERTY_TYPE_TO_SOA: Record<string, string> = {
	single_family: 'SINGLE_FAMILY_HOUSE',
	condo: 'CONDO',
	multi_family: 'MULTI_FAMILY',
	mobile: 'MOBILE',
	land: 'LAND',
	other: 'OTHER',
};
const SOA_TO_PROPERTY_TYPE = invert(PROPERTY_TYPE_TO_SOA);
const PROPERTY_TYPES = Object.keys(PROPERTY_TYPE_TO_SOA);
const asCondo = (type: string) => (type === 'townhouse' ? 'condo' : type);

const STATUS_TO_SOA: Record<string, string> = { sold: 'INACTIVE', rental: 'FOR_RENT' };
const SOA_TO_STATUS = invert(STATUS_TO_SOA);

/**
 * URL sort key (`?sort=ppsf&order=asc`) → SOA `sortColumn` (enum in the property service OpenAPI,
 * `/v3/api-docs`, ListingSearchForm). The SOA enum (PRICE, DOM…) is set in
 * server/soa/listing/map.ts toSoaSort; only columns SOA can sort (no yearBuilt); nearbysearch ignores these camelCase names.
 */
const SORT_COLUMNS: Record<string, string> = {
	price: 'listPrice',
	ppsf: 'pricePerSqft',
	sqft: 'sqftSize',
	new: 'onMarketDate',
	lot: 'lotSize',
	beds: 'bedroom',
	baths: 'bathroom',
	updated: 'updatedAt',
};
const SORT_KEYS = invert(SORT_COLUMNS);

// URL key `price` ↔ SOA `minPrice` / `maxPrice`.
const RANGES = ['price', 'bed', 'bath', 'sqft', 'lot', 'year', 'hoa'].map((key) => {
	const name = key[0].toUpperCase() + key.slice(1);
	return { key, min: `min${name}`, max: `max${name}` };
});

const FLAG_TO_SOA: Record<string, string> = {
	photo: 'hasPhoto',
	construction: 'isNewConstruction',
	openhouse: 'isOpenHousesOnly',
};
// Dropped for sold and rental.
const ON_MARKET_FLAGS = ['construction', 'openhouse'];

/** Property search filters in our words, in the order they are written. */
export const PROPERTY_FIELDS: FilterField[] = [
	// first: POI links write it right after the map box
	{ key: 'poi', kind: 'ids' },
	...RANGES.map(({ key }): FilterField => ({ key, kind: 'range' })),
	{ key: 'propertyType', kind: 'many', values: [...PROPERTY_TYPES, 'townhouse'] },
	{
		key: 'propertyStatus',
		kind: 'one',
		values: Object.keys(STATUS_TO_SOA),
		inPath: { sold: 'sold', rental: 'rentals' },
		brackets: true,
	},
	...Object.keys(FLAG_TO_SOA).map((key): FilterField => ({ key, kind: 'flag' })),
	{ key: 'sort', kind: 'one', values: Object.keys(SORT_COLUMNS), exact: true },
	{ key: 'order', kind: 'one', values: ['asc', 'desc'], exact: true },
	{ key: 'size', kind: 'number' },
	{ key: 'index', kind: 'number' },
];

function isOffMarket(status: any) {
	return status === 'INACTIVE' || status === 'FOR_RENT';
}

/**
 * @param {Record<string, unknown>} [query]
 * @returns {Record<string, unknown>}
 */
export function getFilterByQuery(query: Record<string, any> = {}) {
	const source: Record<string, any> = query && typeof query === 'object' ? query : {};
	const values = parseFilter(PROPERTY_FIELDS, source);
	const filter: Record<string, any> = {};

	for (const { key, min, max } of RANGES) {
		if (values[key]?.min !== undefined) filter[min] = values[key].min;
		if (values[key]?.max !== undefined) filter[max] = values[key].max;
	}
	if (values.propertyType) {
		const types: string[] = values.propertyType;
		filter.propertyTypes = [...new Set(types.map((type) => PROPERTY_TYPE_TO_SOA[asCondo(type)]))];
	}
	if (values.propertyStatus) {
		filter.searchPropertyStatus = STATUS_TO_SOA[values.propertyStatus];
	}
	for (const [key, soa] of Object.entries(FLAG_TO_SOA)) {
		if (values[key] && !(ON_MARKET_FLAGS.includes(key) && values.propertyStatus)) {
			filter[soa] = true;
		}
	}
	// `sort=price&order=desc` → SOA sortColumn / sortOrder (desc unless `order=asc`, given once).
	if (values.sort) {
		filter.sortColumn = SORT_COLUMNS[values.sort];
		filter.sortOrder = source.order === 'asc' ? 'asc' : 'desc';
	}
	if (values.size !== undefined) filter.maxCountPerPage = values.size;
	if (values.index !== undefined) filter.pageIndex = values.index;

	// Map viewport (`ne` / `sw` query) → SOA bounds.
	const coords = parseMapCoords(source);
	if (coords) {
		filter.maxLat = coords.ne.lat;
		filter.maxLng = coords.ne.lng;
		filter.minLat = coords.sw.lat;
		filter.minLng = coords.sw.lng;
	}

	return filter;
}

/**
 * Filter dropdown value (`{ price: [min, max], propertyType: [], propertyStatus, tags: [] }`)
 * to a search filter, through the same rules as the URL query.
 */
export function getFilterByDropdown(value: Record<string, string | string[]> = {}) {
	const values: Record<string, unknown> = {};
	for (const { key } of RANGES) {
		const range = value[key];
		if (Array.isArray(range)) {
			values[key] = { min: range[0], max: range[1] };
		}
	}
	const tags = Array.isArray(value.tags) ? value.tags : [];
	for (const key of Object.keys(FLAG_TO_SOA)) {
		values[key] = tags.includes(key);
	}
	return getFilterByQuery({
		...queryByFields(PROPERTY_FIELDS, values),
		propertyType: value.propertyType,
		propertyStatus: value.propertyStatus,
	});
}

/** Search filter (SOA words) → values by key in our words: the `filter` of `buildLink`. */
export function filterBySoa(filter: Record<string, any>) {
	const source: Record<string, any> = filter && typeof filter === 'object' ? filter : {};
	const offMarket = isOffMarket(source.searchPropertyStatus);
	const values: Record<string, unknown> = {
		propertyStatus: SOA_TO_STATUS[source.searchPropertyStatus],
		size: source.maxCountPerPage,
		index: source.pageIndex,
	};

	for (const { key, min, max } of RANGES) {
		values[key] = { min: source[min], max: source[max] };
	}
	if (Array.isArray(source.propertyTypes)) {
		values.propertyType = propertyTypesOfSoa(source.propertyTypes);
	}
	for (const [key, soa] of Object.entries(FLAG_TO_SOA)) {
		values[key] = source[soa] === true && !(offMarket && ON_MARKET_FLAGS.includes(key));
	}
	if (SORT_KEYS[source.sortColumn]) {
		values.sort = SORT_KEYS[source.sortColumn];
		values.order = source.sortOrder === 'asc' ? 'asc' : 'desc';
	}

	return values;
}

/**
 * @param {Record<string, unknown>} [filter]
 * @returns {Record<string, string | string[]>}
 */
export function getQueryByFilter(filter: Record<string, any> = {}) {
	return queryByFields(PROPERTY_FIELDS, filterBySoa(filter));
}

/**
 * @param {Record<string, unknown>} [filter]
 * @returns {string}
 */
export function getQueryStringByFilter(filter: Record<string, any> = {}) {
	return formatFilter(PROPERTY_FIELDS, filterBySoa(filter));
}

export const FILTER_PROPERTY_TYPES = PROPERTY_TYPES;
export const FILTER_PROPERTY_STATUSES = [
	{ value: '', label: 'For sale' },
	{ value: 'sold', label: 'Sold' },
	{ value: 'rental', label: 'Rental' },
];

/**
 * URL property types of a filter's `propertyTypes`: the SOA enum, or URL values (geo canvas
 * filters). `townhouse` is condo upstream.
 */
export function propertyTypesOfSoa(types: unknown[]): string[] {
	const values = types
		.map((value) => String(value).trim())
		.map((value) => {
			return asCondo(SOA_TO_PROPERTY_TYPE[value] || value.toLowerCase());
		});
	return [...new Set(values.filter((value) => PROPERTY_TYPES.includes(value)))];
}

/** Filter label of a property type value: `single_family` → "Single Family". */
export function propertyTypeLabel(value: string) {
	if (value === 'condo') return 'Condo/Townhouse';
	return titleCase(String(value).replace(/_/g, ' '));
}

const STATUS_WORDS: Record<string, string> = { sold: 'sold', rental: 'for rent' };

/**
 * Search page heading: "<type | Homes> <for sale | sold | for rent> in <place>", or
 * "... nearby <poi>" for a point-of-interest search (a school). One selected type names it.
 */
export function searchHeading(opts: {
	place?: string;
	poi?: string;
	propertyTypes?: string[];
	status?: string;
}): string | null {
	const { place, poi, propertyTypes = [], status = '' } = opts;
	if (!place && !poi) return null;
	const what = propertyTypes.length === 1 ? propertyTypeLabel(propertyTypes[0]) : 'Homes';
	const verb = STATUS_WORDS[status] || 'for sale';
	return poi ? `${what} ${verb} nearby ${poi}` : `${what} ${verb} in ${place}`;
}
