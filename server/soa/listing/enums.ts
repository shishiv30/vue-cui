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

// Our sortColumn (helpers/filter.ts SORT_COLUMNS) → the SOA enum nearbysearch honors (verified:
// PRICE, DOM, SQFT, PRICEPERSQFT…, order ASC / DESC). onMarketDate desc = fewest days on market.
// yearBuilt has no SOA enum: never put it in a URL (helpers/filter.ts SORT_COLUMNS).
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
