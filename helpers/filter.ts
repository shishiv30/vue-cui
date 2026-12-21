import { titleCase } from './geo';
import { parseMapCoords } from './url';
/**
 * Property listing query string ↔ SOA nearby-search filter fields.
 * URL enums are lowercase. SOA enums are uppercase.
 */

const PROPERTY_TYPES = ['single_family', 'condo', 'multi_family', 'mobile', 'land', 'other'];

const PROPERTY_TYPE_SET = new Set(PROPERTY_TYPES);

/**
 * URL property type → SOA `propertyTypes` enum (nearbysearch/v2, checked on live Austin data).
 * SOA has no SINGLE_FAMILY or TOWNHOUSE: either one fails the whole search. Townhouses are
 * listed as CONDO ("Condo/Townhouse").
 */
const PROPERTY_TYPE_TO_SOA: Record<string, string> = {
	single_family: 'SINGLE_FAMILY_HOUSE',
	condo: 'CONDO',
	townhouse: 'CONDO',
	multi_family: 'MULTI_FAMILY',
	mobile: 'MOBILE',
	land: 'LAND',
	other: 'OTHER',
};
const SOA_TO_PROPERTY_TYPE: Record<string, string> = {
	SINGLE_FAMILY_HOUSE: 'single_family',
	CONDO: 'condo',
	MULTI_FAMILY: 'multi_family',
	MOBILE: 'mobile',
	LAND: 'land',
	OTHER: 'other',
};

const STATUS_TO_SOA = {
	sold: 'INACTIVE',
	rental: 'FOR_RENT',
};

const SOA_TO_STATUS = {
	INACTIVE: 'sold',
	FOR_RENT: 'rental',
};

const RANGE_FIELDS = [
	{ key: 'price', min: 'minPrice', max: 'maxPrice' },
	{ key: 'bed', min: 'minBed', max: 'maxBed' },
	{ key: 'bath', min: 'minBath', max: 'maxBath' },
	{ key: 'sqft', min: 'minSqft', max: 'maxSqft' },
	{ key: 'lot', min: 'minLot', max: 'maxLot' },
	{ key: 'year', min: 'minYear', max: 'maxYear' },
	{ key: 'hoa', min: 'minHoa', max: 'maxHoa' },
];

const FLAG_FIELDS = [
	{ key: 'photo', soa: 'hasPhoto' },
	{ key: 'construction', soa: 'isNewConstruction' },
	{ key: 'openhouse', soa: 'isOpenHousesOnly' },
];

function asList(query: any, key: any) {
	const raw = query[`${key}[]`] !== undefined ? query[`${key}[]`] : query[key];
	if (raw == null || raw === '') {
		return [];
	}
	const list = Array.isArray(raw) ? raw : [raw];
	return list.map((value) => String(value).trim().toLowerCase()).filter(Boolean);
}

function parseRange(value: any) {
	if (typeof value !== 'string' || !value.includes('_')) {
		return null;
	}
	const parts = value.split('_');
	if (parts.length !== 2) {
		return null;
	}
	const [minRaw, maxRaw] = parts;
	const min = minRaw === '' ? undefined : Number(minRaw);
	const max = maxRaw === '' ? undefined : Number(maxRaw);
	if (minRaw !== '' && !Number.isFinite(min)) {
		return null;
	}
	if (maxRaw !== '' && !Number.isFinite(max)) {
		return null;
	}
	if (min === undefined && max === undefined) {
		return null;
	}
	return { min, max };
}

function formatRange(min: any, max: any) {
	if (min === undefined && max === undefined) {
		return '';
	}
	const minText = min === undefined || min === null || min === '' ? '' : String(min);
	const maxText = max === undefined || max === null || max === '' ? '' : String(max);
	if (minText === '' && maxText === '') {
		return '';
	}
	return `${minText}_${maxText}`;
}

function parseNumber(value: any) {
	if (value == null || value === '') {
		return undefined;
	}
	const number = Number(Array.isArray(value) ? value[0] : value);
	if (!Number.isFinite(number)) {
		return undefined;
	}
	return number;
}

function isOffMarket(status: any) {
	return status === 'INACTIVE' || status === 'FOR_RENT';
}

/**
 * @param {Record<string, unknown>} [query]
 * @returns {Record<string, unknown>}
 */
/**
 * URL sort key (`?sort=ppsf&order=asc`) → SOA `sortColumn` (enum in the property service OpenAPI,
 * `/v3/api-docs`, ListingSearchForm). The SOA enum (PRICE, DOM…) is set in
 * server/routes/api.soa.property.ts toSoaSort; only columns SOA can sort (no yearBuilt); nearbysearch ignores these camelCase names.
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
const SORT_KEYS = Object.fromEntries(Object.entries(SORT_COLUMNS).map(([k, c]) => [c, k]));

export function getFilterByQuery(query: Record<string, any> = {}) {
	const filter: Record<string, any> = {};
	const source: Record<string, any> = query && typeof query === 'object' ? query : {};

	for (const field of RANGE_FIELDS) {
		const raw = source[field.key];
		const value = Array.isArray(raw) ? raw[0] : raw;
		const range = parseRange(typeof value === 'string' ? value : '');
		if (!range) {
			continue;
		}
		if (range.min !== undefined) {
			filter[field.min] = range.min;
		}
		if (range.max !== undefined) {
			filter[field.max] = range.max;
		}
	}

	// "townhouse" (old links, geo canvas) is read as condo
	const propertyTypes = asList(source, 'propertyType').filter(
		(value) => PROPERTY_TYPE_TO_SOA[value],
	);
	if (propertyTypes.length) {
		filter.propertyTypes = [...new Set(propertyTypes.map((value) => PROPERTY_TYPE_TO_SOA[value]))];
	}

	const status = asList(source, 'propertyStatus')[0];
	if (status && (STATUS_TO_SOA as Record<string, string>)[status]) {
		filter.searchPropertyStatus = (STATUS_TO_SOA as Record<string, string>)[status];
	}

	for (const field of FLAG_FIELDS) {
		const raw = Array.isArray(source[field.key]) ? source[field.key][0] : source[field.key];
		if (String(raw).toLowerCase() === 'true') {
			filter[field.soa] = true;
		}
	}

	if (isOffMarket(filter.searchPropertyStatus)) {
		delete filter.isNewConstruction;
		delete filter.isOpenHousesOnly;
	}

	// `sort=price&order=desc` → SOA sortColumn / sortOrder (desc unless `order=asc`).
	const sort = Array.isArray(source.sort) ? source.sort[0] : source.sort;
	if (SORT_COLUMNS[sort]) {
		filter.sortColumn = SORT_COLUMNS[sort];
		filter.sortOrder = source.order === 'asc' ? 'asc' : 'desc';
	}

	const pageSize = parseNumber(source.size);
	if (pageSize !== undefined) {
		filter.maxCountPerPage = pageSize;
	}
	const pageIndex = parseNumber(source.index);
	if (pageIndex !== undefined) {
		filter.pageIndex = pageIndex;
	}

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
	const query: Record<string, unknown> = {
		propertyType: value.propertyType,
		propertyStatus: value.propertyStatus,
	};
	for (const field of RANGE_FIELDS) {
		const range = value[field.key];
		if (Array.isArray(range)) {
			query[field.key] = formatRange(range[0], range[1]);
		}
	}
	const tags = Array.isArray(value.tags) ? value.tags : [];
	for (const field of FLAG_FIELDS) {
		if (tags.includes(field.key)) {
			query[field.key] = 'true';
		}
	}
	return getFilterByQuery(query);
}

/**
 * @param {Record<string, unknown>} [filter]
 * @returns {Record<string, string | string[]>}
 */
export function getQueryByFilter(filter: Record<string, any> = {}) {
	const query: Record<string, any> = {};
	const source: Record<string, any> = filter && typeof filter === 'object' ? filter : {};
	const offMarket = isOffMarket(source.searchPropertyStatus);

	for (const field of RANGE_FIELDS) {
		const hasMin =
			source[field.min] !== undefined && source[field.min] !== null && source[field.min] !== '';
		const hasMax =
			source[field.max] !== undefined && source[field.max] !== null && source[field.max] !== '';
		if (!hasMin && !hasMax) {
			continue;
		}
		const text = formatRange(hasMin ? source[field.min] : '', hasMax ? source[field.max] : '');
		if (text) {
			query[field.key] = text;
		}
	}

	if (Array.isArray(source.propertyTypes) && source.propertyTypes.length) {
		const values = propertyTypesOfSoa(source.propertyTypes);
		if (values.length) {
			query['propertyType[]'] = values;
		}
	}

	const status = (SOA_TO_STATUS as Record<string, string>)[source.searchPropertyStatus];
	if (status) {
		query['propertyStatus[]'] = status;
	}

	for (const field of FLAG_FIELDS) {
		if (offMarket && (field.key === 'construction' || field.key === 'openhouse')) {
			continue;
		}
		if (source[field.soa] === true) {
			query[field.key] = 'true';
		}
	}

	if (SORT_KEYS[source.sortColumn]) {
		query.sort = SORT_KEYS[source.sortColumn];
		query.order = source.sortOrder === 'asc' ? 'asc' : 'desc';
	}

	if (
		source.maxCountPerPage !== undefined &&
		source.maxCountPerPage !== null &&
		source.maxCountPerPage !== ''
	) {
		query.size = String(source.maxCountPerPage);
	}
	if (source.pageIndex !== undefined && source.pageIndex !== null && source.pageIndex !== '') {
		query.index = String(source.pageIndex);
	}

	return query;
}

/**
 * @param {Record<string, unknown>} [filter]
 * @returns {string}
 */
export function getQueryStringByFilter(filter: Record<string, any> = {}) {
	const query = getQueryByFilter(filter);
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (Array.isArray(value)) {
			value.forEach((item) => params.append(key, item));
		} else if (value !== undefined && value !== '') {
			params.append(key, String(value));
		}
	}
	return params.toString();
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
			const url = SOA_TO_PROPERTY_TYPE[value] || value.toLowerCase();
			return url === 'townhouse' ? 'condo' : url;
		});
	return [...new Set(values.filter((value) => PROPERTY_TYPE_SET.has(value)))];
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
