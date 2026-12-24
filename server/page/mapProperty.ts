import { mapListingsToCards, mapPropertyDetailToArticle } from '../../helpers/article.js';
import type { HistoryEntry, Listing, ListingSearch } from '../../helpers/types/listing.js';

export function uiPayloadToPayload(
	payload:
		| {
				geo?: unknown;
				prId?: unknown;
				filter?: unknown;
		  }
		| null
		| undefined,
) {
	const source = payload || {};
	return {
		geo: source.geo,
		prId: source.prId,
		filter: source.filter,
	};
}

export function apiDataToUiData(
	listing: Listing | null,
	history: HistoryEntry[] | null,
	nearby: ListingSearch | null,
) {
	const detail = mapPropertyDetailToArticle(listing, history);
	const articles = mapListingsToCards(nearby?.listings);
	return { detail, articles, articleTotalCount: nearby?.totalCount ?? 0 };
}
