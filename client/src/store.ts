import { defineStore } from 'pinia';
import type { ArticleUiModel } from './components/articleModel';
import type { PropertyDetailModel } from './components/detailModel';
import type { GroupDropdownField } from './components/groupdropdownModel';
import type { HeaderUiModel } from './components/headerModel';
import type { ListUiModel } from './components/listModel';

export type PageLink = {
	href: string;
	text: string;
};

export type LinkGroup = {
	title: string;
	links: PageLink[];
};

export type FooterLink = {
	href: string;
	text?: string;
	icon?: string;
	ariaLabel?: string;
};

export type FooterModel = {
	contact: {
		title: string;
		email: string;
		phone: string;
		address: string;
	};
	social: {
		title: string;
		links: FooterLink[];
	};
	menu: FooterLink[];
	appName: string;
	year: number;
};

export type BreadcrumbModel = {
	links: { text: string; href?: string }[];
};

/** Market section (helpers/market.ts `mapMarket`). */
export type MarketModel = {
	title: string;
	month: string;
	tiles: { label: string; value: string }[];
	priceLinks: PageLink[];
	faq: { q: string; a: string }[];
};

/**
 * Below-fold data loaded after mount. Search (`moreUrl`, DS-15): `schools`.
 * Detail (`/api/property/detail/{id}/more`, DS-16): all fields.
 */
export type MoreModel = {
	schools?: ListUiModel | null;
	places?: { title: string; list: ListUiModel }[] | null;
	market?: MarketModel | null;
	forSale?: ArticleUiModel[] | null;
	sold?: ArticleUiModel[] | null;
};

/** One below-fold call per slot: the search page, and the open listing. */
export type MoreSlot = 'search' | 'detail';

export type MoreState = 'loading' | 'loaded' | 'empty' | 'error';

/** One metric of the trends page: a bar list per geo line (helpers/market.ts `mapTrends`). */
export type TrendsModel = {
	title: string;
	lines: { label: string; rows: { month: string; value: string; percent: number }[] }[];
}[];

export type PropertyKind = 'home' | 'sitemap' | 'search' | 'trends' | '';

export type PropertyState = {
	title: string;
	marker: string;
	kind: PropertyKind;
	header: HeaderUiModel | null;
	footer: FooterModel | null;
	breadcrumb: BreadcrumbModel | null;
	/** Page geo (`helpers/geo.ts`). Breadcrumb links are built from this. */
	geo: Record<string, unknown> | null;
	groups: LinkGroup[];
	states: PageLink[];
	articles: ArticleUiModel[];
	filters: GroupDropdownField[];
	detail: PropertyDetailModel | null;
	/** Search page heading, e.g. "Homes for sale in Austin, TX". */
	heading: string | null;
	/** Google encoded polylines, one per ring, of the current geo. */
	/** Geo boundary key; the map loads the shape from /api/geo-boundary/:key. */
	boundaryKey: string | null;
	market: MarketModel | null;
	trends: TrendsModel | null;
	nearby: LinkGroup[];
	moreUrl: string | null;
	more: Record<MoreSlot, MoreModel | null>;
	moreState: Record<MoreSlot, MoreState>;
};

export type UiData = {
	seo?: { title?: string; h1?: string; description?: string };
	data?: Partial<PropertyState>;
};

const emptyState = (): PropertyState => ({
	title: 'Property',
	marker: 'vue-property',
	kind: '',
	header: null,
	footer: null,
	breadcrumb: null,
	geo: null,
	groups: [],
	states: [],
	articles: [],
	filters: [],
	detail: null,
	heading: null,
	boundaryKey: null,
	market: null,
	trends: null,
	nearby: [],
	moreUrl: null,
	more: { search: null, detail: null },
	moreState: { search: 'loading', detail: 'loading' },
});

const moreTokens: Record<MoreSlot, number> = { search: 0, detail: 0 };

export const usePropertyStore = defineStore('property', {
	state: emptyState,
	actions: {
		hydrate(next: Partial<PropertyState>) {
			const current = emptyState();
			(Object.keys(current) as (keyof PropertyState)[]).forEach((key) => {
				if (key in next) {
					this[key] = next[key] as never;
				}
			});
		},
		applyUi(ui: UiData) {
			if (ui.seo?.title) {
				this.title = ui.seo.title;
			}
			const data = ui.data;
			if (!data) {
				return;
			}
			if (Array.isArray(data.articles)) {
				this.articles = data.articles;
			}
			if (Array.isArray(data.groups)) {
				this.groups = data.groups;
			}
			if (data.footer) {
				this.footer = data.footer;
			}
			if (data.header) {
				this.header = data.header;
			}
			// Always replace, so a page without one clears the last page's.
			if ('breadcrumb' in data) {
				this.breadcrumb = data.breadcrumb ?? null;
			}
			if ('geo' in data) {
				this.geo = data.geo ?? null;
			}
			if (data.detail) {
				this.detail = data.detail;
			}
			if (data.kind) {
				this.kind = data.kind;
			}
			// Per-geo sections: always replace, so a page without them clears the last geo's.
			if ('heading' in data) {
				this.heading = data.heading ?? null;
			}
			if ('boundaryKey' in data) {
				this.boundaryKey = data.boundaryKey ?? null;
			}
			if ('market' in data) {
				this.market = data.market ?? null;
			}
			if ('trends' in data) {
				this.trends = data.trends ?? null;
			}
			if ('nearby' in data) {
				this.nearby = data.nearby ?? [];
			}
			if ('moreUrl' in data) {
				this.moreUrl = data.moreUrl ?? null;
			}
		},
		/**
		 * One below-fold call per slot, after mount. A newer call in the same slot wins; the
		 * sections keep their reserved height in every state.
		 */
		async loadMore(url: string, slot: MoreSlot = 'search') {
			const token = ++moreTokens[slot];
			this.moreState[slot] = 'loading';
			this.more[slot] = null;
			try {
				const response = await fetch(url);
				const more = response.ok ? ((await response.json()) as MoreModel) : null;
				if (token !== moreTokens[slot]) {
					return;
				}
				this.more[slot] = more;
				this.moreState[slot] = !more
					? 'error'
					: Object.values(more).some(Boolean)
						? 'loaded'
						: 'empty';
			} catch {
				if (token === moreTokens[slot]) {
					this.moreState[slot] = 'error';
				}
			}
		},
		async loadPage(url: string) {
			const response = await fetch(url);
			if (!response.ok) {
				return null;
			}
			const ui = (await response.json()) as UiData;
			this.applyUi(ui);
			return ui;
		},
	},
});
