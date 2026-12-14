/**
 * POI categories (data: data/comps/poiCategories.js), the one source of truth for the poi-service, the geo canvas parser and the
 * client. `id` is the upstream POI SOA category id (2, 3, 5, 6 match upstream; the rest are ours).
 * `words` are what users type (lowercase, singular and plural). `types` are Overture categories.
 * `radiusMiles` is the default "near" distance.
 */
import {
	POI_CATEGORIES as CATEGORIES,
	POI_ANCHOR_TYPES,
	POI_BRANDS as BRANDS,
	POI_ANCHOR_ALIASES as ALIASES,
	POI_EMPLOYERS as EMPLOYERS,
} from '../data/comps/poiCategories.js';

export type PoiCategory = {
	key: string;
	id: number;
	name: string;
	displayOrder: number;
	words: string[];
	types: string[];
	radiusMiles: number;
};

export const POI_CATEGORIES: PoiCategory[] = CATEGORIES;
export { POI_ANCHOR_TYPES };
/** Popular employer → HQ "City ST". */
export const POI_EMPLOYERS: Record<string, string> = EMPLOYERS;
export const POI_BRANDS: Record<string, string> = BRANDS;
/** Nickname → name words of a popular anchor ("msft" → "microsoft"). */
export const POI_ANCHOR_ALIASES: Record<string, string> = ALIASES;

export const POI_CATEGORY_BY_KEY = new Map(POI_CATEGORIES.map((c) => [c.key, c]));
export const POI_CATEGORY_BY_ID = new Map(POI_CATEGORIES.map((c) => [c.id, c]));
