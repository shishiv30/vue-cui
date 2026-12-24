/** Listing data as the app reads it. `server/soa/listing/` implements these. */

/** Where a listing is, in our field names. */
export type ListingAddress = {
	state?: string;
	city?: string;
	county?: string;
	zipcode?: string;
	street?: string;
	lat?: number;
	lng?: number;
};

/** `name`: `ACTIVE`, `PENDING`, `SOLD`, …; `displayName`: the label of a sub-status. */
export type ListingStatus = { name?: string; displayName?: string };

export type Listing = {
	/** Property record id: the only id (urls, tracking, property calls). */
	propertyId: string;
	geo: Record<string, any> | null;
	bed?: number;
	bath?: number;
	attributes?: unknown;
	price?: number;
	listingStatus?: ListingStatus;
	isRental: boolean;
	openHouses?: Record<string, unknown>[];
	photos: string[] | null;
	listingTypeDisplay: string;
	histories?: HistoryRow[];
	[key: string]: any;
};

export type ListingSearch = { listings: Listing[]; totalCount: number };

/** One past event of a property. `note` stands in when there is no price. */
export type HistoryEntry = {
	date: string;
	kind: string;
	price?: number | string;
	note: string;
};

/** A history entry as the page shows it. */
export type HistoryRow = { date: string; title: string; subtitle: string };
