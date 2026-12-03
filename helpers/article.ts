import { formatPrice, formatNumber } from '../client/js/core/format.js';
import { geoDistance, getCityPath, getGeoDisplayText, getZipcodePath } from './geo.js';
import {
	mapHistoryRowsToTimelineComp,
	mapOpenHousesToComp,
	mapSOADataToMetadata,
	normalizeGroupedFeatures,
} from './property.js';

/** A pin farther than this (degrees, ~55 km) from the page's median pin is bad position data. */
const PIN_OUTLIER_DEGREES = 0.5;

function median(values: number[]) {
	const sorted = [...values].sort((a, b) => a - b);
	const mid = sorted.length >> 1;
	return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Drops the `pin` (the card stays) of listings whose position is far from the rest of the page,
 * so a wrong lat/lng never reaches the map. Needs 3+ pins to tell the odd one out.
 */
export function dropOutlierPins<T extends { pin: { lat: number; lng: number } | null }>(
	cards: T[],
) {
	const pins = cards.map((card) => card.pin).filter((pin) => pin !== null);
	if (pins.length < 3) {
		return cards;
	}
	const center = {
		lat: median(pins.map((pin) => pin.lat)),
		lng: median(pins.map((pin) => pin.lng)),
	};
	return cards.map((card) =>
		card.pin && geoDistance(card.pin, center) > PIN_OUTLIER_DEGREES ? { ...card, pin: null } : card,
	);
}

/** Photos a card carries for its card slider; the detail page loads the full album. */
const CARD_PHOTO_LIMIT = 10;

/**
 * @param {unknown} groupedFeatures
 * @returns {Array<{ key: string, value: string, desc: string }>}
 */
export function mapGroupedFeaturesToAttrs(groupedFeatures: any) {
	const groups = normalizeGroupedFeatures(groupedFeatures);
	if (!groups) {
		return [];
	}
	const attrs = [];
	for (const name of Object.keys(groups)) {
		const items = groups[name];
		if (!Array.isArray(items) || !items.length) {
			continue;
		}
		const value = items
			.filter((item) => item != null && String(item).trim())
			.map((item) => String(item).trim())
			.join(', ');
		if (!value) {
			continue;
		}
		const key = name.charAt(0).toUpperCase() + name.slice(1);
		attrs.push({ key, value, desc: key });
	}
	return attrs;
}

/**
 * @param {unknown} soaListings
 * @returns {object[]}
 */
export function mapSOADataListToArticles(soaListings: any) {
	if (!Array.isArray(soaListings)) {
		return [];
	}
	return soaListings
		.map(mapSOADataToMetadata)
		.filter(Boolean)
		.map((meta) => mapPropertyToArticle(meta));
}

/**
 * Listing cards for the client: the card fields plus `pin` (map position and price). The raw
 * `metadata` (photos, attributes, agent fields; ~2.5 KB a card) stays on the server.
 */
export function mapSOADataListToCards(soaListings: any) {
	const cards = mapSOADataListToArticles(soaListings).map(({ metadata, ...card }) => {
		const geo = metadata?.geo;
		const pin =
			typeof geo?.lat === 'number' && typeof geo?.lng === 'number'
				? { lat: geo.lat, lng: geo.lng, price: Number(metadata.price) || 0 }
				: null;
		return { ...card, pin };
	});
	return dropOutlierPins(cards);
}

export function mapPropertyToAttrs(property: any, allAttrs = false) {
	let attrs = [];
	if (property.price) {
		attrs.push({
			key: 'Est',
			value: `$${formatNumber(property.price)}`,
			desc: 'Estimate Price',
		});
	}
	if (property.bed) {
		attrs.push({
			key: 'Bd',
			value: property.bed,
			desc: 'Bedrooms',
		});
	}
	if (property.bath) {
		attrs.push({
			key: 'Ba',
			value: property.bath,
			desc: 'Bathrooms',
		});
	}
	if (property.areaDisplay) {
		attrs.push({
			key: property.areaUnit,
			value: property.areaDisplay,
			desc: 'Lot Size',
		});
	}
	if (property.pricePerArea) {
		attrs.push({
			key: `/${property.areaUnit}`,
			value: `${formatNumber(Math.round(property.pricePerArea))}`,
			desc: 'Price Per Sqft',
		});
	}

	if (property.yearBuilt) {
		attrs.push({
			key: 'Yr',
			value: property.yearBuilt,
			desc: 'Year Built',
		});
	}

	if (allAttrs) {
		attrs.push({
			key: 'Agent',
			value: property.agentListFullName,
			desc: 'Agent',
		});

		attrs.push({
			key: 'Office',
			value: property.officeListName,
			desc: 'Office',
		});

		attrs.push({
			key: 'Phone',
			value: property.officeListPhone,
			desc: 'Phone',
		});

		attrs.push(...mapGroupedFeaturesToAttrs(property.groupedFeatures));
	}
	return attrs;
}

/**
 * Map normalized property metadata to the article card shape used by the `Article` component.
 *
 * @param {object} property — metadata from `mapSOADataToMetadata`
 * @returns {object}
 */
export function mapPropertyToArticle(property: any, isFull = false) {
	const listingStatus = property.listingStatus;
	const status =
		listingStatus &&
		typeof listingStatus === 'object' &&
		/** @type {Record<string, unknown>} */ listingStatus.name != null
			? String(/** @type {Record<string, unknown>} */ listingStatus.name)
			: '';
	const daysOnMarket = property.daysOnMarket;
	const officeListName = property.officeListName;

	let tags = [];

	switch (status.toUpperCase()) {
		case 'ACTIVE': {
			const openHouse = property.openHouses;
			const dom = daysOnMarket;
			if (openHouse && openHouse.length > 0) {
				tags.push({ className: 'safe active', text: 'Open House' });
			} else if ((dom && parseInt(dom, 10) <= 7) || dom === 0) {
				tags.push({ className: 'safe active', text: 'New' });
			} else {
				tags.push({ className: 'safe active', text: 'For Sale' });
			}
			break;
		}
		case 'PENDING':
			tags.push({
				text: 'Pending',
				className: 'tip',
			});
			break;
		case 'SOLD':
			tags.push({ className: 'minor', text: 'Sold' });
			break;

		case 'OFF_MARKET':
			tags.push({ className: 'minor', text: 'Off Market' });
			break;

		case 'REMOVED':
			tags.push({ className: 'minor', text: 'Removed' });
			break;
	}

	if (property.priceChange && status.toUpperCase() === 'ACTIVE') {
		if (property.priceChange > 0) {
			tags.push({ className: 'safe', text: `Increased ${formatPrice(property.priceChange)}` });
		} else if (property.priceChange < 0) {
			tags.push({
				className: 'danger',
				text: `Reduced ${formatPrice(Math.abs(property.priceChange))}`,
			});
		}
	}

	let attrs = mapPropertyToAttrs(property, isFull);

	const geo = property.geo;
	const displayAddress = getGeoDisplayText(geo);
	const geoPath =
		geo?.zipcode && geo?.state
			? getZipcodePath(geo.zipcode, geo.state)
			: geo?.city && geo?.state
				? getCityPath(geo.city, geo.state)
				: '';

	return {
		metadata: property,
		id: property.propertyId,
		img: Array.isArray(property.photos) ? property.photos[0] : undefined,
		images:
			Array.isArray(property.photos) && property.photos.length > 1
				? property.photos.slice(0, CARD_PHOTO_LIMIT)
				: undefined,
		imgTag: officeListName,
		imgAlt: displayAddress,
		title: displayAddress,
		path: geoPath ? `/property/${geoPath}/` : '/property/',
		tags,
		attrs,
	};
}

/**
 * @param {object[]} tags
 * @returns {{ items: object[] }|null}
 */
export function mapTagsToComp(tags: any) {
	if (!Array.isArray(tags) || !tags.length) {
		return null;
	}
	return { items: tags };
}

/**
 * @param {unknown} photos — preview URL strings from metadata
 * @param {string} [alt]
 * @returns {{ images: string[], initialIndex: number, alt: string }|null}
 */
export function mapAlbumToComp(photos: any, alt = '') {
	const images = Array.isArray(photos) ? photos : [];
	if (!images.length) {
		return null;
	}
	return {
		images,
		initialIndex: 0,
		alt,
	};
}

/**
 * @param {unknown} description
 * @returns {{ text: string }|null}
 */
export function mapParagraphToComp(description: any) {
	if (description == null || description === '') {
		return null;
	}
	return { text: String(description) };
}

/**
 * @param {object[]} attrs
 * @param {string} [heading]
 * @returns {{ heading: string, items: object[] }|null}
 */
export function mapRecordToComp(attrs: any, heading = 'Facts') {
	if (!Array.isArray(attrs) || !attrs.length) {
		return null;
	}
	return { heading, items: attrs };
}

/**
 * Map SOA listing (+ optional histories) to the detail models rendered by `Detail.vue`.
 *
 * @see docs/listing-data-pipeline.md (map: listing-pipeline)
 * @param {object|null|undefined} soaListing — raw SOA listing
 * @param {unknown} [historiesRaw]
 * @returns {object|null}
 */
export function mapPropertyDetailToArticle(soaListing: any, historiesRaw: any = null) {
	const metadata = mapSOADataToMetadata(soaListing, historiesRaw);
	if (!metadata || !metadata.listingUrl) {
		return null;
	}
	const card = mapPropertyToArticle(metadata, true);
	const tags = Array.isArray(card.tags) ? card.tags.slice() : [];
	const geo = metadata.geo;
	if (geo?.city) {
		tags.push({ text: String(geo.city), className: 'default' });
	}
	if (geo?.zipcode) {
		tags.push({ text: String(geo.zipcode), className: 'default' });
	}

	// Heading: street address (h1) over "City, ST 12345" (sup).
	const locality = [geo?.city, [geo?.state, geo?.zipcode].filter(Boolean).join(' ')]
		.filter(Boolean)
		.join(', ');

	return {
		metadata,
		title: geo?.address ? String(geo.address) : card.title,
		subtitle: geo?.address ? locality : '',
		tags: mapTagsToComp(tags),
		album: mapAlbumToComp(metadata.photos, card.title || ''),
		paragraph: mapParagraphToComp(metadata.description),
		record: mapRecordToComp(card.attrs),
		openHouses: mapOpenHousesToComp(metadata.openHouses),
		timeline: mapHistoryRowsToTimelineComp(metadata.histories),
	};
}

/**
 * SEO fields for a property detail page from metadata + comp models (no raw SOA listing).
 *
 * @param {object} detail — result of `mapPropertyDetailToArticle`
 * @returns {{ title: string, description: string, desc: string, keywords: string }|null}
 */
export function buildDetailSeo(detail: any) {
	if (!detail || !detail.metadata) {
		return null;
	}
	const { metadata } = detail;
	const listingStatus = metadata.listingStatus;
	const statusLabel =
		listingStatus &&
		typeof listingStatus === 'object' &&
		/** @type {Record<string, unknown>} */ listingStatus.displayName != null
			? String(/** @type {Record<string, unknown>} */ listingStatus.displayName)
			: '';
	const title = [detail.title, detail.subtitle].filter(Boolean).join(', ');
	const description = detail.paragraph?.text || '';
	return {
		title: `${title}${statusLabel ? ` | ${statusLabel}` : ''} - property`,
		description,
		desc: description,
		keywords: `${title}${statusLabel ? `, ${statusLabel}` : ''}, property`,
	};
}

/**
 * @param {object[]} properties
 * @returns {object[]}
 */
export function mapPropertiesToArticles(properties: any) {
	return properties.map((property: any) => mapPropertyToArticle(property));
}
