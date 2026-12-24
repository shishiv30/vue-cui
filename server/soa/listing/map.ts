// @ts-nocheck
/** Listing mapping: our input -> upstream body and query. Pure. */
import { getNearestCityByLatLng } from '../../../helpers/ip.js';
import { formatSqft } from '../../../helpers/format.js';
import { mapAddressToGeo } from '../../../helpers/geo.js';
import { stringToDate } from '../../../helpers/datetime.js';
import { normalizeGroupedFeatures } from '../../../helpers/property.js';
import {
	FLAG_TO_SOA,
	LISTING_TYPE_DISPLAY,
	NEARBY_NUMERIC_FLAGS,
	PROPERTY_TYPE_TO_SOA,
	RENTAL_TYPE_DISPLAY,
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

/** Photo URL suffixes → preview `_p.webp` (case-insensitive). */
const PHOTO_WEBP_SUFFIX = /(?:_r|_l|_p)?\.webp$/i;

/** Preview size of a webp photo url (`_p.webp`). */
export function toPreviewPhotoUrl(url) {
	return String(url).replace(PHOTO_WEBP_SUFFIX, '_p.webp');
}

/** `photos` (urls or `{ url }`) → preview urls. */
export function toPhotoUrls(photos) {
	if (!Array.isArray(photos)) {
		return [];
	}
	return photos
		.map((item) => (typeof item === 'string' ? item : item?.url))
		.filter((url) => typeof url === 'string' && url.trim())
		.map((url) => toPreviewPhotoUrl(url.trim()));
}

/** Upstream `address` → our field names (`ListingAddress`), values as they are. */
export function toAddress(address) {
	if (!address || typeof address !== 'object') {
		return null;
	}
	return {
		state: address.state ?? address.stateCode,
		city: address.city,
		county: address.county,
		zipcode: address.zipCode ?? address.zipcode,
		street: address.addressInfo ?? address.street ?? address.addressLine1,
		lat: address.latitude,
		lng: address.longitude,
	};
}

/**
 * @param {Record<string, unknown>} listing
 * @returns {unknown}
 */
function listingPrice(listing: any) {
	if (listing.listingStatus.name === 'SOLD') {
		return listing.soldPrice || listing.closePrice;
	} else if (listing.listingStatus.name !== 'ACTIVE' && listing.listingStatus.name !== 'PENDING') {
		return listing.closePrice || listing.soldPrice || listing.listPrice;
	}
	return listing.listPrice;
}

/**
 * One upstream listing → `Listing` (helpers/types/listing.ts), or null without a property id.
 *
 * @see docs/listing-data-pipeline.md (map: listing-pipeline)
 */
export function toListing(soaListing) {
	if (!soaListing || typeof soaListing !== 'object') {
		return null;
	}
	const L = soaListing;
	// propertyId (property record id) is the only id: URLs, tracking and every property API call.
	const propertyId = String(L.mlsPublicRecordAssociation?.id || '').trim();
	if (!propertyId) {
		return null;
	}
	const address = L.address && typeof L.address === 'object' ? L.address : null;

	const sqftTotal = L.sqftTotal;
	const lotSizeSqft = L.lotSizeSqft;
	const price = listingPrice(L);
	const area = Number(sqftTotal || lotSizeSqft);
	const areaUnit = 'Sqft';
	const areaDisplay = area > 0 ? formatSqft(Number(area)) : '';
	const pricePerArea = area > 0 && price > 0 ? price / area : null;
	// consumer-web `isRentals`: FOR_RENT status or rental details on the listing.
	const isRental = L.listingStatus?.name === 'FOR_RENT' || !!L.rentalDetails;
	const listingType = L.listingType?.name;

	return {
		propertyId,
		geo: mapAddressToGeo(toAddress(address)),
		bed: L.bedrooms,
		bath: L.bathroomsTotal,
		attributes: L.attributesTags,
		price,
		listingStatus: L.listingStatus,
		isRental,
		openHouses: L.currentOpenHouses,
		priceChange: L.priceChangeAmount,
		grage: L.parkingGarageSpace,
		mlsNumber: L.mlsNumber,
		mlsId: L?.mls?.id,
		mlsName: L?.mls?.name,
		sqftTotal,
		lotSizeSqft,
		area,
		areaUnit,
		areaDisplay,
		pricePerArea,
		yearBuilt: L.yearBuilt,
		photos: L?.photos?.length > 0 ? toPhotoUrls(L.photos) : null,
		photoCount: L?.photoCount ?? 0,
		closeDate: L.closeDate ? stringToDate(L.closeDate) : null,
		soldDate: L.soldDate ? stringToDate(L.soldDate) : null,
		createDate: L.createdAt ? stringToDate(L.createdAt) : null,
		listDate: L.listDate ? stringToDate(L.listDate) : null,
		// On-market time (to the second): "for sale 7 minutes", "sold after 21 hours".
		onMarketDate: L.onMarketDateTime ? stringToDate(L.onMarketDateTime) : null,
		// Our own simple type from the enum: SINGLE_FAMILY_HOUSE → "Single Family", CONDO → "Condo".
		listingType,
		listingTypeDisplay:
			(isRental && RENTAL_TYPE_DISPLAY[listingType]) ||
			LISTING_TYPE_DISPLAY[listingType] ||
			'Other',
		officeListName: L.officeListName,
		daysOnMarket: L.daysOnMarket,
		listingUrl: L.listingUrl,
		description: L.publicRemarks,
		agentLicenses: L.agentLicenses,
		agentListFullName: L.agentListFullName,
		officeListPhone: L.officeListPhone,
		groupedFeatures: normalizeGroupedFeatures(L.groupedFeatures),
	};
}

/** Upstream listing rows → listings; rows without a property id are dropped. */
export function toListings(rows) {
	return Array.isArray(rows) ? rows.map(toListing).filter(Boolean) : [];
}

/** A search answer → `ListingSearch`; null when the call failed. No rows → a count of 0. */
export function toListingSearch(raw) {
	if (!raw) return null;
	const found = raw.listings?.length > 0;
	return {
		listings: toListings(raw.listings),
		totalCount: found ? (raw.articleTotalCount ?? raw.totalCount ?? 0) : 0,
	};
}

/** The history rows of an answer: `{ data }` or not, a list or a list in an object. */
function historyRows(raw) {
	const data = raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw;
	const list = Array.isArray(data)
		? data
		: data?.histories || data?.list || data?.items || data?.records;
	return Array.isArray(list) ? list : [];
}

export function toHistoryEntry(row) {
	const o = row && typeof row === 'object' ? row : {};
	const note = [o.description, o.remarks].find((value) => typeof value === 'string');
	return {
		date: String(
			o.eventDate || o.transactionDate || o.date || o.closeDate || o.recordedDate || '',
		).trim(),
		kind: String(o.eventType || o.type || o.status || o.event || '').trim(),
		...(o.price != null && o.price !== '' && { price: o.price }),
		note: note ? note.trim() : '',
	};
}

/** A history answer → `HistoryEntry[]`; null when the call failed. */
export function toHistory(raw) {
	return raw == null ? null : historyRows(raw).map(toHistoryEntry);
}
