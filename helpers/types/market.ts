/** Market statistics as the app reads them. `server/soa/market/` implements these. */

/** One month of one area; `month` is `YYYY/MM`. */
export type MarketMonth = {
	month: string;
	listPrice?: number;
	daysOnMarket?: number;
	pricePerSqft?: number;
	inventory?: number;
};

export type Market = {
	neighborhood?: MarketMonth[] | null;
	zipcode?: MarketMonth[] | null;
	city?: MarketMonth[] | null;
	county?: MarketMonth[] | null;
};
