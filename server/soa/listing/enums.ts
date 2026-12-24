/** Upstream values of the listing search. */

// nearbysearch/v2 rejects JSON booleans on these flags (400); it takes 1 / 0.
export const NEARBY_NUMERIC_FLAGS = [
	'hasPhoto',
	'isNewConstruction',
	'isOpenHousesOnly',
	'isNewListingsOnly',
	'isReducedPrice',
	'isDistressed',
	'isVirtualTourLinkOnly',
];

// Our sort (helpers/filter.ts SORTS) → the upstream column name.
export const SORT_COLUMNS: Record<string, string> = {
	price: 'listPrice',
	ppsf: 'pricePerSqft',
	sqft: 'sqftSize',
	new: 'onMarketDate',
	lot: 'lotSize',
	beds: 'bedroom',
	baths: 'bathroom',
	updated: 'updatedAt',
};

// Upstream column name → the SOA enum nearbysearch honors (verified:
// PRICE, DOM, SQFT, PRICEPERSQFT…, order ASC / DESC). onMarketDate desc = fewest days on market.
// yearBuilt has no SOA enum: never put it in a URL (helpers/filter.ts SORTS).
export const SOA_SORT: Record<string, [string, boolean?]> = {
	listPrice: ['PRICE'],
	pricePerSqft: ['PRICEPERSQFT'],
	sqftSize: ['SQFT'],
	onMarketDate: ['DOM', true],
	lotSize: ['LOT_SIZE'],
	bedroom: ['BEDS'],
	bathroom: ['BATHS'],
	updatedAt: ['UPDATED'],
};

/**
 * Our property type → `propertyTypes` enum (nearbysearch/v2, checked on live Austin data).
 * There is no SINGLE_FAMILY or TOWNHOUSE: either one fails the whole search. Townhouses are
 * listed as CONDO.
 */
export const PROPERTY_TYPE_TO_SOA: Record<string, string> = {
	single_family: 'SINGLE_FAMILY_HOUSE',
	condo: 'CONDO',
	townhouse: 'CONDO',
	multi_family: 'MULTI_FAMILY',
	mobile: 'MOBILE',
	land: 'LAND',
	other: 'OTHER',
};

export const STATUS_TO_SOA: Record<string, string> = { sold: 'INACTIVE', rental: 'FOR_RENT' };

export const FLAG_TO_SOA: Record<string, string> = {
	photo: 'hasPhoto',
	construction: 'isNewConstruction',
	openhouse: 'isOpenHousesOnly',
};
