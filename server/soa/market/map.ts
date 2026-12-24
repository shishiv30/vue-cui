/** Market mapping: upstream answer -> `Market` (helpers/types/market.ts). Pure. */
import type { Market, MarketMonth } from '../../../helpers/types/market.js';

const LISTS = {
	neighborhood: 'dailyNeighborhoodStatisticsList',
	zipcode: 'dailyZipcodeStatisticsList',
	city: 'dailyCityStatisticsList',
	county: 'dailyCountyStatisticsList',
} as const;

const toMonth = (stat: any): MarketMonth => ({
	month: stat.monthYear,
	listPrice: stat.allTypeMedianListPrice,
	daysOnMarket: stat.allTypeMedianDom,
	pricePerSqft: stat.allTypeMedianPricePerSqftHouse,
	inventory: stat.allTypeTotalInventory,
});

export function toMarket(raw: any): Market | null {
	if (!raw) return null;
	return Object.fromEntries(
		Object.entries(LISTS).map(([area, key]) => [
			area,
			Array.isArray(raw[key]) ? raw[key].map(toMonth) : null,
		]),
	);
}
