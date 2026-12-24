// @ts-nocheck
/** Listing mapping: our input -> upstream body and query. Pure. */
import { getNearestCityByLatLng } from '../../../helpers/ip.js';
import {
	FLAG_TO_SOA,
	NEARBY_NUMERIC_FLAGS,
	PROPERTY_TYPE_TO_SOA,
	SOA_SORT,
	SORT_COLUMNS,
	STATUS_TO_SOA,
} from './enums.js';

function getSearchInputByGeo(geo = {}) {
	if (!geo) {
		return '';
	}
	if (geo.zipcode && geo.state) {
		return `${geo.zipcode} ${geo.state}`;
	}
	if (geo.neighborhood && geo.city && geo.state) {
		return `${geo.neighborhood} ${geo.city} ${geo.state}`;
	}
	if (geo.city && geo.state) {
		return `${geo.city} ${geo.state}`;
	}
	if (geo.county && geo.state) {
		return `${geo.county} ${geo.state}`;
	}
	if (geo.state) {
		return geo.state;
	}
	return '';
}

function toSoaSort(body) {
	const [column, flip] = SOA_SORT[body.sortColumn] || [];
	if (!column) {
		delete body.sortColumn;
		delete body.sortOrder;
		return;
	}
	const asc = (body.sortOrder === 'asc') !== Boolean(flip);
	body.sortColumn = column;
	body.sortOrder = asc ? 'ASC' : 'DESC';
}

/** The search filter (helpers/filter.ts, our words) → the upstream search fields. */
export function toSoaFilter(filter) {
	const out = {};
	// `price` → `minPrice` / `maxPrice`, and the same for the others.
	for (const key of ['price', 'bed', 'bath', 'sqft', 'lot', 'year', 'hoa']) {
		const name = key[0].toUpperCase() + key.slice(1);
		if (filter[key]?.min !== undefined) out[`min${name}`] = filter[key].min;
		if (filter[key]?.max !== undefined) out[`max${name}`] = filter[key].max;
	}
	if (filter.propertyType) {
		out.propertyTypes = [...new Set(filter.propertyType.map((type) => PROPERTY_TYPE_TO_SOA[type]))];
	}
	if (filter.propertyStatus) out.searchPropertyStatus = STATUS_TO_SOA[filter.propertyStatus];
	for (const [key, name] of Object.entries(FLAG_TO_SOA)) {
		if (filter[key]) out[name] = true;
	}
	if (filter.sort) {
		out.sortColumn = SORT_COLUMNS[filter.sort];
		out.sortOrder = filter.order;
	}
	if (filter.size !== undefined) out.maxCountPerPage = filter.size;
	if (filter.index !== undefined) out.pageIndex = filter.index;
	// Map viewport → bounds.
	if (filter.box) {
		out.maxLat = filter.box.ne.lat;
		out.maxLng = filter.box.ne.lng;
		out.minLat = filter.box.sw.lat;
		out.minLng = filter.box.sw.lng;
	}
	return out;
}

const invert = (table) => Object.fromEntries(Object.entries(table).map(([a, b]) => [b, a]));

/**
 * The reverse of `toSoaFilter`, for filters stored with upstream words (geo canvas feedback
 * records saved before SOA-07). A filter in our words comes back as it is.
 */
export function fromSoaFilter(filter = {}) {
	const names = invert(FLAG_TO_SOA);
	const { townhouse, ...types } = PROPERTY_TYPE_TO_SOA;
	const typeNames = invert(types);
	const statuses = invert(STATUS_TO_SOA);
	const sorts = invert(SORT_COLUMNS);
	const out = {};
	for (const [key, value] of Object.entries(filter || {})) {
		const range = /^(min|max)(Price|Bed|Bath|Sqft|Lot|Year|Hoa)$/.exec(key);
		if (range) {
			const field = range[2].toLowerCase();
			out[field] = { ...out[field], [range[1]]: value };
		} else if (key === 'propertyTypes') out.propertyType = value.map((v) => typeNames[v] ?? v);
		else if (key === 'searchPropertyStatus') out.propertyStatus = statuses[value];
		else if (key === 'sortColumn') out.sort = sorts[value];
		else if (key === 'sortOrder') out.order = value;
		else if (key === 'maxCountPerPage') out.size = value;
		else if (key === 'pageIndex') out.index = value;
		else out[names[key] ?? key] = value;
	}
	return out;
}

export function getSearchHousePayload(geo, filter = { pageSize: 50, pageIndex: 1 }) {
	let body = {
		input: getSearchInputByGeo(geo),
		searchType: geo?.type?.toUpperCase(),
	};
	if (filter && typeof filter === 'object') {
		Object.assign(body, filter);
		toSoaSort(body);
		// Rentals need the flag as well as the status, or the upstream returns nothing.
		if (body.searchPropertyStatus === 'FOR_RENT') {
			body.isRental = 1;
		}
		for (const key of NEARBY_NUMERIC_FLAGS) {
			if (typeof body[key] === 'boolean') {
				body[key] = body[key] ? 1 : 0;
			}
		}
		// Map search by viewport: with a geo (boundary) it is not a roam, without one it is.
		if (body.maxLat !== undefined) {
			body.isHomeRoam = !body.input;
			// nearbysearch/v2 needs an input and a type: a roam is a STATE box search in the state
			// of the viewport center (verified).
			if (!body.input) {
				const state = getNearestCityByLatLng(
					(body.maxLat + body.minLat) / 2,
					(body.maxLng + body.minLng) / 2,
					null,
				)?.state;
				if (state) {
					body.input = state;
					body.searchType = 'STATE';
				}
			}
		}
	}
	return body;
}

/** The upstream reads `location=lat,lng`; separate `lat` / `lng` params return 400. */
export function withLocation(query = {}) {
	const { lat, lng, ...rest } = query;
	if (rest.location || lat == null || lng == null) return query;
	return { ...rest, location: `${lat},${lng}` };
}
