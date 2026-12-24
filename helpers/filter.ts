import {
	formatFilter,
	parseFilter,
	queryByFields,
	type Filter,
	type FilterField,
	type Range,
} from './filterFormat';
import { titleCase } from './geo';
import { parseMapCoords } from './url';
/**
 * The property search filter in our words: the values `parseFilter(PROPERTY_FIELDS, …)` gives,
 * plus `box` (the map viewport). server/soa/listing/ turns it into the upstream words.
 * The query format itself: filterFormat.ts.
 */

const PROPERTY_TYPES = ['single_family', 'condo', 'multi_family', 'mobile', 'land', 'other'];
// `townhouse` is read as condo ("Condo/Townhouse").
const asCondo = (type: string) => (type === 'townhouse' ? 'condo' : type);
const RANGES = ['price', 'bed', 'bath', 'sqft', 'lot', 'year', 'hoa'];
const FLAGS = ['photo', 'construction', 'openhouse'];
// Dropped for sold and rental.
const ON_MARKET_FLAGS = ['construction', 'openhouse'];
const STATUSES = ['sold', 'rental'];
// `yearBuilt` cannot be sorted: never put it in a URL.
const SORTS = ['price', 'ppsf', 'sqft', 'new', 'lot', 'beds', 'baths', 'updated'];

/** Property search filters, in the order they are written. */
export const PROPERTY_FIELDS: FilterField[] = [
	// first: POI links write it right after the map box
	{ key: 'poi', kind: 'ids' },
	...RANGES.map((key): FilterField => ({ key, kind: 'range' })),
	{ key: 'propertyType', kind: 'many', values: [...PROPERTY_TYPES, 'townhouse'] },
	{
		key: 'propertyStatus',
		kind: 'one',
		values: STATUSES,
		inPath: { sold: 'sold', rental: 'rentals' },
		brackets: true,
	},
	...FLAGS.map((key): FilterField => ({ key, kind: 'flag' })),
	{ key: 'sort', kind: 'one', values: SORTS, exact: true },
	{ key: 'order', kind: 'one', values: ['asc', 'desc'], exact: true },
	{ key: 'size', kind: 'number' },
	{ key: 'index', kind: 'number' },
];

/** Property types of a list: known ones only, townhouse as condo, once each. */
export function propertyTypesOf(types: unknown[]): string[] {
	const values = types.map((value) => asCondo(String(value).trim().toLowerCase()));
	return [...new Set(values.filter((value) => PROPERTY_TYPES.includes(value)))];
}

const isRange = (value: unknown): value is Range =>
	Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** `Object.assign` for filters: the two ends of a range add up (`price.min` + `price.max`). */
export function mergeFilter(target: Filter, ...sources: (Filter | undefined)[]): Filter {
	for (const source of sources) {
		for (const [key, value] of Object.entries(source ?? {})) {
			target[key] = isRange(value) ? { ...target[key], ...value } : value;
		}
	}
	return target;
}

/** A filter's parts by name: `price.min`, `price.max`, `propertyType`, `sort`… */
export function filterEntries(filter: Filter = {}): [string, unknown][] {
	return Object.entries(filter).flatMap(([key, value]): [string, unknown][] =>
		isRange(value)
			? Object.entries(value).map(([end, number]) => [`${key}.${end}`, number])
			: [[key, value]],
	);
}

/**
 * A filter as the search reads it: known parts only, townhouse as condo, no on-market flag for
 * sold and rental, and a sort always has an order.
 */
export function searchFilter(values: Filter = {}): Filter {
	const filter: Filter = {};
	for (const key of RANGES) {
		const { min, max } = values[key] ?? {};
		if (min !== undefined || max !== undefined) {
			filter[key] = {
				...(min !== undefined && { min }),
				...(max !== undefined && { max }),
			};
		}
	}
	const types = Array.isArray(values.propertyType) ? propertyTypesOf(values.propertyType) : [];
	if (types.length) filter.propertyType = types;
	if (STATUSES.includes(values.propertyStatus)) filter.propertyStatus = values.propertyStatus;
	for (const key of FLAGS) {
		if (values[key] === true && !(filter.propertyStatus && ON_MARKET_FLAGS.includes(key))) {
			filter[key] = true;
		}
	}
	if (SORTS.includes(values.sort)) {
		filter.sort = values.sort;
		filter.order = values.order === 'asc' ? 'asc' : 'desc';
	}
	if (values.size !== undefined) filter.size = values.size;
	if (values.index !== undefined) filter.index = values.index;
	return filter;
}

/**
 * @param {Record<string, unknown>} [query]
 * @returns {Record<string, unknown>}
 */
export function getFilterByQuery(query: Record<string, any> = {}) {
	const source: Record<string, any> = query && typeof query === 'object' ? query : {};
	// `order` is desc unless `order=asc` is given once.
	const filter = searchFilter({ ...parseFilter(PROPERTY_FIELDS, source), order: source.order });
	const box = parseMapCoords(source);
	if (box) filter.box = box;
	return filter;
}

/**
 * Filter dropdown value (`{ price: [min, max], propertyType: [], propertyStatus, tags: [] }`)
 * to a search filter, through the same rules as the URL query.
 */
export function getFilterByDropdown(value: Record<string, string | string[]> = {}) {
	const values: Record<string, unknown> = {};
	for (const key of RANGES) {
		const range = value[key];
		if (Array.isArray(range)) {
			values[key] = { min: range[0], max: range[1] };
		}
	}
	const tags = Array.isArray(value.tags) ? value.tags : [];
	for (const key of FLAGS) {
		values[key] = tags.includes(key);
	}
	return getFilterByQuery({
		...queryByFields(PROPERTY_FIELDS, values),
		propertyType: value.propertyType,
		propertyStatus: value.propertyStatus,
	});
}

/**
 * @param {Record<string, unknown>} [filter]
 * @returns {Record<string, string | string[]>}
 */
export function getQueryByFilter(filter: Record<string, any> = {}) {
	return queryByFields(PROPERTY_FIELDS, searchFilter(filter));
}

/**
 * @param {Record<string, unknown>} [filter]
 * @returns {string}
 */
export function getQueryStringByFilter(filter: Record<string, any> = {}) {
	return formatFilter(PROPERTY_FIELDS, searchFilter(filter));
}

export const FILTER_PROPERTY_TYPES = PROPERTY_TYPES;
export const FILTER_PROPERTY_STATUSES = [
	{ value: '', label: 'For sale' },
	{ value: 'sold', label: 'Sold' },
	{ value: 'rental', label: 'Rental' },
];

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
