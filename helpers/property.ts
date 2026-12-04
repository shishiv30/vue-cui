import { formatNumber, formatSqft } from '../client/js/core/format.js';
import { mapAddressToGeo, titleCase } from './geo.js';
import { stringToDate } from './datetime.js';

/**
 * SOA `listingType.name` → our short label. Unknown → "Other".
 */
const LISTING_TYPE_DISPLAY: Record<string, string> = {
	SINGLE_FAMILY_HOUSE: 'House',
	MULTI_FAMILY: 'Multi-family',
	COMMERCIAL: 'Commercial',
	LAND: 'Lot/Land',
	MOBILE: 'Mobile',
	CONDO: 'Condo/Townhouse',
};
/** Rentals: units read as apartments. Falls back to LISTING_TYPE_DISPLAY. */
const RENTAL_TYPE_DISPLAY: Record<string, string> = {
	CONDO: 'Apartment',
	MULTI_FAMILY: 'Apartment',
};
/** SOA photo URL suffixes → preview `_p.webp` (case-insensitive). */
const SOA_PHOTO_WEBP_SUFFIX = /(?:_r|_l|_p)?\.webp$/i;

/**
 * Unwrap SOA API envelope `{ data }` or return the payload as-is.
 * @param {unknown} raw
 * @returns {unknown}
 */
function unwrapPropertyApiPayload(raw: any) {
	if (raw == null || typeof raw !== 'object') {
		return raw;
	}
	const o = /** @type {Record<string, unknown>} */ raw;
	if ('data' in o) {
		return o.data;
	}
	return raw;
}

/**
 * Normalize SOA webp photo URL to preview size (`_p.webp`).
 * @param {string} url
 * @returns {string}
 */
export function toSoaPreviewPhotoUrl(url: any) {
	return String(url).replace(SOA_PHOTO_WEBP_SUFFIX, '_p.webp');
}

/**
 * SOA Pure `photos` array → preview URL strings (`_p.webp`).
 * @param {unknown} photos
 * @returns {string[]}
 */
export function mapSoaPhotosToUrls(photos: any) {
	if (!Array.isArray(photos)) {
		return [];
	}
	const out = [];
	for (const item of photos) {
		if (typeof item === 'string' && item.trim()) {
			out.push(toSoaPreviewPhotoUrl(item.trim()));
		} else if (item && typeof item === 'object') {
			const url = /** @type {Record<string, unknown>} */ item.url;
			if (typeof url === 'string' && url.trim()) {
				out.push(toSoaPreviewPhotoUrl(url.trim()));
			}
		}
	}
	return out;
}

/**
 * @param {unknown} groupedFeatures — object or JSON string from SOA
 * @returns {Record<string, string[]>|null}
 */
export function normalizeGroupedFeatures(groupedFeatures: any) {
	if (groupedFeatures == null) {
		return null;
	}
	let raw = groupedFeatures;
	if (typeof groupedFeatures === 'string') {
		try {
			raw = JSON.parse(groupedFeatures);
		} catch {
			return null;
		}
	}
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return null;
	}
	return /** @type {Record<string, string[]>} */ raw;
}

/**
 * @param {Record<string, unknown>} listing
 * @returns {unknown}
 */
function resolveSoaListingPrice(listing: any) {
	if (listing.listingStatus.name === 'SOLD') {
		return listing.soldPrice || listing.closePrice;
	} else if (listing.listingStatus.name !== 'ACTIVE' && listing.listingStatus.name !== 'PENDING') {
		return listing.closePrice || listing.soldPrice || listing.listPrice;
	}
	return listing.listPrice;
}

/**
 * Map SOA Pure listing (+ optional histories) to normalized metadata for article mappers.
 * List cards use listing only; detail pages pass `historiesRaw` for a sorted `histories` array.
 *
 * @see docs/listing-data-pipeline.md (map: listing-pipeline)
 * @param {object|null|undefined} soaListing
 * @param {unknown} [historiesRaw]
 * @returns {object|null}
 */
export function mapSOADataToMetadata(soaListing: any, historiesRaw: any = null) {
	if (!soaListing || typeof soaListing !== 'object') {
		return null;
	}
	const L = /** @type {Record<string, unknown>} */ soaListing;
	// propertyId (property record id) is the only id: URLs, tracking and every property API call.
	const propertyId = String(L.mlsPublicRecordAssociation?.id || '').trim();
	if (!propertyId) {
		return null;
	}
	const address =
		L.address && typeof L.address === 'object'
			? /** @type {Record<string, unknown>} */ L.address
			: null;

	const sqftTotal = L.sqftTotal;
	const lotSizeSqft = L.lotSizeSqft;
	const price = resolveSoaListingPrice(L);
	const area = Number(sqftTotal || lotSizeSqft);
	const areaUnit = 'Sqft';
	const areaDisplay = area > 0 ? formatSqft(Number(area)) : '';
	const pricePerArea = area > 0 && price > 0 ? price / area : null;
	// consumer-web `isRentals`: FOR_RENT status or rental details on the listing.
	const isRental = L.listingStatus?.name === 'FOR_RENT' || !!L.rentalDetails;
	const listingType = L.listingType?.name;

	const meta: Record<string, any> = {
		propertyId,
		geo: mapAddressToGeo(address),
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
		photos: L?.photos?.length > 0 ? mapSoaPhotosToUrls(L.photos) : null,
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

	if (historiesRaw != null) {
		meta.histories = mapHistoriesToDatelist(historiesRaw);
	}

	return meta;
}

/**
 * Collect photo URLs from a SOA Pure listing (`photos` only).
 * @param {object} listing
 * @returns {string[]}
 */
export function collectPhotoUrls(listing: any) {
	if (!listing || typeof listing !== 'object') {
		return [];
	}
	return mapSoaPhotosToUrls(/** @type {Record<string, unknown>} */ listing.photos);
}

/**
 * Public remarks / description text from listing.
 * @param {object|null} listing
 * @returns {string}
 */
export function extractListingDescription(listing: any) {
	if (!listing || typeof listing !== 'object') {
		return '';
	}
	const L = /** @type {Record<string, unknown>} */ listing;
	const parts = [L.publicRemarks, L.remarks, L.listingDescription, L.description, L.remark]
		.filter((x) => typeof x === 'string' && x.trim())
		.map((x) => String(x).trim());
	return parts[0] || '';
}

/**
 * Normalize histories API payload to an array.
 * @param {unknown} raw
 * @returns {object[]}
 */
export function normalizeHistoryList(raw: any) {
	const data = unwrapPropertyApiPayload(raw);
	if (Array.isArray(data)) {
		return data;
	}
	if (data && typeof data === 'object') {
		const d = /** @type {Record<string, unknown>} */ data;
		const list = d.histories || d.list || d.items || d.records;
		if (Array.isArray(list)) {
			return list;
		}
	}
	return [];
}

/**
 * @param {object} h
 * @returns {{ date: string, title: string, subtitle: string }}
 */
export function mapHistoryRow(h: any) {
	if (!h || typeof h !== 'object') {
		return { date: '', title: '', subtitle: '' };
	}
	const o = /** @type {Record<string, unknown>} */ h;
	const date = String(
		o.eventDate || o.transactionDate || o.date || o.closeDate || o.recordedDate || '',
	).trim();
	const title = String(o.eventType || o.type || o.status || o.event || 'Record').trim();
	let subtitle = '';
	if (o.price != null && o.price !== '') {
		subtitle = typeof o.price === 'number' ? `$${formatNumber(o.price)}` : String(o.price);
	} else if (typeof o.description === 'string') {
		subtitle = o.description.trim();
	} else if (typeof o.remarks === 'string') {
		subtitle = o.remarks.trim();
	}
	return { date, title, subtitle };
}

/**
 * @param {unknown} historiesRaw
 * @returns {Array<{ date: string, title: string, subtitle: string }>}
 */
export function mapHistoriesToDatelist(historiesRaw: any) {
	const rows = normalizeHistoryList(historiesRaw).map(mapHistoryRow);
	rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
	return rows;
}

/**
 * Map sorted history rows to the `DetailBodyTimeline.vue` data shape.
 * @param {Array<{ date: string, title: string, subtitle: string }>} rows
 * @returns {{ heading: string, intro: string, entries: object[] }|null}
 */
export function mapHistoryRowsToTimelineComp(rows: any) {
	if (!Array.isArray(rows) || !rows.length) {
		return null;
	}
	return {
		heading: 'History',
		intro: '',
		entries: rows.map((row) => ({
			type: 'desc',
			date: row.date,
			text: row.title,
			price: row.subtitle || '',
		})),
	};
}

/**
 * Map SOA `currentOpenHouses` rows to the `DetailBodyOpenHouses.vue` shape.
 * @param {unknown} openHouses
 * @returns {{ heading: string, items: object[] }|null}
 */
export function mapOpenHousesToComp(openHouses: any) {
	if (!Array.isArray(openHouses) || !openHouses.length) {
		return null;
	}
	const items = openHouses.filter((row) => row && typeof row === 'object');
	if (!items.length) {
		return null;
	}
	return {
		heading: 'Open Houses',
		items,
	};
}

/**
 * City schools (`schools/sortable`) → ListUiModel, or null when there are none.
 * Rating 0 means not rated. Third-party URLs are dropped (docs/api/school.md §6).
 */
export function mapCitySchools(raw: any) {
	const schools = Array.isArray(raw?.schools) ? raw.schools : [];
	if (!schools.length) {
		return null;
	}
	return {
		items: schools.map((school: any) => ({
			icon: 'icon-graduation-cap',
			theme: school.rating > 0 ? 'major' : '',
			sub: [school.level, school.districtName].filter(Boolean).join(' · '),
			title: school.rating > 0 ? `Rating ${school.rating}/10` : 'Not rated',
			desc: String(school.name || '').trim(),
		})),
	};
}

/**
 * Assigned schools of a point (`assignedSchools`) → ListUiModel, or null when there are none.
 * Distance is already in miles. Contract: docs/api/school.md §4.2.
 */
export function mapAssignedSchools(raw: any) {
	const schools = Array.isArray(raw?.assignedSchools) ? raw.assignedSchools : [];
	if (!schools.length) {
		return null;
	}
	return {
		items: schools.map((school: any) => ({
			icon: 'icon-graduation-cap',
			theme: school.rating > 0 ? 'major' : '',
			sub: [school.level, school.distance > 0 ? `${school.distance.toFixed(1)} mi` : '']
				.filter(Boolean)
				.join(' · '),
			title: school.rating > 0 ? `Rating ${school.rating}/10` : 'Not rated',
			desc: String(school.schoolName || '').trim(),
		})),
	};
}

const METERS_PER_MILE = 1609.344;

/** POI category id (`POI_CATEGORY_IDS`) → row icon and theme. Unknown ids: `icon-map-marker`, no theme. */
const POI_STYLES: Record<number, { icon: string; theme: string }> = {
	2: { icon: 'icon-glass', theme: 'major' },
	3: { icon: 'icon-shopping-basket', theme: 'minor' },
	5: { icon: 'icon-tree', theme: 'safe' },
	6: { icon: 'icon-coffee', theme: 'tip' },
};

/** Upstream names and addresses are ALL CAPS. */

/**
 * Nearby places → one tab per category (`{ title, list }`), ordered by `displayOrder`,
 * closest first, one row per name, `perTab` rows. No places → null. Contract: docs/api/poi.md.
 */
export function mapPlaces(raw: any, perTab = 5) {
	const places = Array.isArray(raw?.places) ? raw.places : [];
	const categories = Array.isArray(raw?.availableCategories) ? raw.availableCategories : [];
	const tabs = [...categories]
		.sort((a: any, b: any) => a.displayOrder - b.displayOrder)
		.map((category: any) => {
			const names = new Set();
			const items = places
				.filter((place: any) => place.categoryId === category.categoryId)
				.sort((a: any, b: any) => a.distance - b.distance)
				.filter((place: any) => !names.has(place.name) && names.add(place.name))
				.slice(0, perTab)
				.map((place: any) => ({
					sub: `${(place.distance / METERS_PER_MILE).toFixed(1)} mi`,
					title: titleCase(place.poiTypeName),
					desc: titleCase(place.name),
					icon: POI_STYLES[category.categoryId]?.icon || 'icon-map-marker',
					theme: POI_STYLES[category.categoryId]?.theme,
				}));
			return { title: category.categoryName, list: { items } };
		})
		.filter((tab: any) => tab.list.items.length);
	return tabs.length ? tabs : null;
}
