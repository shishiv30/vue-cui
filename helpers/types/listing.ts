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

export type OpenHouse = {
	startDate?: string;
	startTime?: string;
	endDate?: string;
	endTime?: string;
};

/**
 * What an SOA says about one listing, in our words. `helpers/listing.ts` `buildListing` turns it
 * into a `Listing`.
 */
export type ListingFacts = {
	/** Property record id: the only id (urls, tracking, property calls). */
	propertyId: string;
	address: ListingAddress | null;
	price?: number;
	/** `name`: `ACTIVE`, `PENDING`, `SOLD`. */
	listingStatus?: ListingStatus;
	isRental: boolean;
	/** `SINGLE_FAMILY_HOUSE`, `CONDO`, `MULTI_FAMILY`, `MOBILE`, `LAND`, `COMMERCIAL`. */
	listingType?: string;
	/** Preview-size urls; null when it has none. */
	photos: string[] | null;
	photoCount?: number;
	openHouses?: OpenHouse[];
	/** Feature group → values; an object or its JSON text. */
	groupedFeatures?: unknown;
	/** IANA zone of the property; unknown → dates without a zone are read as UTC. */
	timeZone?: string;
	/** Dates come as text, read in `timeZone` when they have no zone. `onMarketDate` is to the second. */
	closeDate?: string;
	soldDate?: string;
	createDate?: string;
	listDate?: string;
	onMarketDate?: string;
	sqftTotal?: number;
	lotSizeSqft?: number;
	bed?: number;
	bath?: number;
	yearBuilt?: number;
	daysOnMarket?: number;
	priceChange?: number;
	grage?: number;
	listingUrl?: string;
	description?: string;
	attributes?: unknown;
	mlsNumber?: string;
	mlsId?: unknown;
	mlsName?: string;
	officeListName?: string;
	officeListPhone?: string;
	agentListFullName?: string;
	agentLicenses?: unknown;
};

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
	openHouses?: OpenHouse[];
	photos: string[] | null;
	/** IANA zone of the property. */
	timeZone?: string;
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

/** A history entry on the page model. `date` is an ISO timestamp, or empty. */
export type HistoryRow = { date: string; title: string; subtitle: string };
