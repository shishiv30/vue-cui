/**
 * The page's rules for a listing: what is computed from the facts an SOA gives. Every
 * `server/soa/listing/map.ts` ends here, so a new SOA only renames fields.
 */
import { formatSqft } from './format';
import { stringToDate } from './datetime.js';
import { mapAddressToGeo } from './geo.js';
import { normalizeGroupedFeatures } from './property.js';
import type { Listing, ListingFacts } from './types/listing';

/** `Listing.listingType` → our short label. Unknown → "Other". */
const TYPE_LABEL: Record<string, string> = {
	SINGLE_FAMILY_HOUSE: 'House',
	MULTI_FAMILY: 'Multi-family',
	COMMERCIAL: 'Commercial',
	LAND: 'Lot/Land',
	MOBILE: 'Mobile',
	CONDO: 'Condo/Townhouse',
};
/** Rentals: units read as apartments. Falls back to TYPE_LABEL. */
const RENTAL_TYPE_LABEL: Record<string, string> = {
	CONDO: 'Apartment',
	MULTI_FAMILY: 'Apartment',
};

export function buildListing(facts: ListingFacts): Listing {
	const { address, photoCount, groupedFeatures, ...rest } = facts;
	const { isRental, listingType = '', price = 0, sqftTotal, lotSizeSqft } = rest;
	const area = Number(sqftTotal || lotSizeSqft);
	const toDate = (value: unknown) => (value ? stringToDate(value, rest.timeZone) : null);
	return {
		...rest,
		geo: mapAddressToGeo(address),
		area,
		areaUnit: 'Sqft',
		areaDisplay: area > 0 ? formatSqft(area) : '',
		pricePerArea: area > 0 && price > 0 ? price / area : null,
		listingTypeDisplay:
			(isRental && RENTAL_TYPE_LABEL[listingType]) || TYPE_LABEL[listingType] || 'Other',
		photoCount: photoCount ?? 0,
		closeDate: toDate(rest.closeDate),
		soldDate: toDate(rest.soldDate),
		createDate: toDate(rest.createDate),
		listDate: toDate(rest.listDate),
		onMarketDate: toDate(rest.onMarketDate),
		groupedFeatures: normalizeGroupedFeatures(groupedFeatures),
	};
}
