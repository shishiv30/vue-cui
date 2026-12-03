/** One control in the pager: a page number or a gap between ranges. */
export type PaginationItem = { type: 'page'; page: number } | { type: 'ellipsis' };

/**
 * Pager inputs. `pageIndex` is 1-based.
 * The component builds the page list from these three numbers.
 */
export interface PaginationUiModel {
	/** Current page, starting at 1. */
	pageIndex: number;
	/** Rows on one page. */
	pageSize: number;
	/** Rows across every page. */
	totalCount: number;
	/**
	 * Link for a page. `{0}` is the 1-based page number, for example `/property/tx/austin/p-{0}`.
	 * When set, each page is an anchor. When omitted, pages are buttons that emit `change`.
	 */
	hrefTemplate?: string;
	/**
	 * Most page numbers shown at once, including the last page when the list is longer.
	 * Default 7: `1 2 3 4 5 6 … last`.
	 */
	maxLinks?: number;
}

export const paginationMock: PaginationUiModel = {
	pageIndex: 1,
	pageSize: 20,
	totalCount: 540,
};

/** Page count from size and total. Zero when there is nothing to page. */
export function pageCountOf(pageSize: number, totalCount: number): number {
	if (pageSize < 1 || totalCount < 1) {
		return 0;
	}
	return Math.ceil(totalCount / pageSize);
}

/** Default count of page numbers. `1 2 3 4 5 6 … last` is seven. */
export const DEFAULT_MAX_LINKS = 7;

/** Fill `{0}` in a link template with the page number. */
export function paginationHref(template: string, page: number): string {
	return template.replaceAll('{0}', String(page));
}

/**
 * Page numbers for the bar.
 * `maxLinks` is how many numbers show at once. A shorter list shows every page.
 * A longer list shows `1 …` the window `… last`, and near the start that is `1` through `maxLinks - 1`, then the last page.
 */
export function paginationItems(
	pageIndex: number,
	pageCount: number,
	maxLinks = DEFAULT_MAX_LINKS,
): PaginationItem[] {
	if (pageCount < 1) {
		return [];
	}
	const limit = Math.max(1, maxLinks);
	const current = Math.min(Math.max(1, pageIndex), pageCount);
	if (pageCount <= limit) {
		return Array.from({ length: pageCount }, (_, index) => ({ type: 'page', page: index + 1 }));
	}
	const pages: number[] = [];
	const headCount = limit - 1;
	const tailStart = pageCount - (limit - 2);
	if (current <= headCount) {
		for (let page = 1; page <= headCount; page += 1) {
			pages.push(page);
		}
		pages.push(pageCount);
	} else if (current >= tailStart) {
		pages.push(1);
		for (let page = tailStart; page <= pageCount; page += 1) {
			pages.push(page);
		}
	} else {
		const inner = limit - 2;
		const end = Math.min(pageCount - 1, current - Math.floor((inner - 1) / 2) + inner - 1);
		const start = Math.max(2, end - inner + 1);
		pages.push(1);
		for (let page = start; page <= end; page += 1) {
			pages.push(page);
		}
		pages.push(pageCount);
	}
	const items: PaginationItem[] = [];
	pages.forEach((page, index) => {
		const previous = pages[index - 1];
		if (previous != null && page - previous > 1) {
			items.push({ type: 'ellipsis' });
		}
		items.push({ type: 'page', page });
	});
	return items;
}
