import { defineStore } from 'pinia';
import type { AdminRecord } from '../../helpers/geoCanvas/adminStats';
import type { ArticleUiModel } from './components/articleModel';
import type { PropertyDetailModel } from './components/detailModel';
import type { GroupDropdownField } from './components/groupDropdownModel';
import type { HeaderUiModel, HeaderUser } from './components/headerModel';
import type { ListUiModel } from './components/listModel';
import { getJson } from './utils/fetchJson';
import type { WorkflowState } from '../../helpers/workflow';

export type PageLink = {
	href: string;
	text: string;
	/** Second link after the text, e.g. "(3 cities)". */
	extra?: { href: string; text: string };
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
 * Below-fold geo sections, one call each (`/api/geo-section/:section`), made when the section
 * scrolls into view. Input is geo info: a geo path (search page) or the open listing's point.
 */
export type GeoSectionModels = {
	schools: ListUiModel | null;
	places: { title: string; list: ListUiModel }[] | null;
	market: MarketModel | null;
	forSale: ArticleUiModel[] | null;
	sold: ArticleUiModel[] | null;
};

export type GeoSection = keyof GeoSectionModels;

/** What a page passes to the section components: each section's model and loading flag. */
export type GeoSectionView = {
	[K in GeoSection]: { model: GeoSectionModels[K]; loading: boolean };
};

/** `/api/geo-section/:section` url for a geo path or a point; extra params (e.g. `exclude`). */
export function geoSectionUrl(section: GeoSection, query: Record<string, string | number>) {
	const params = new URLSearchParams();
	Object.entries(query).forEach(([key, value]) => {
		if (value !== '' && value != null) {
			params.set(key, String(value));
		}
	});
	return `/api/geo-section/${section}?${params}`;
}

/** Last request per section: `done` false while it is in flight. */
export type GeoSectionEntry<K extends GeoSection = GeoSection> = {
	url: string | null;
	done: boolean;
	model: GeoSectionModels[K];
};

/** One metric of the trends page: a bar list per geo line (helpers/market.ts `mapTrends`). */
export type TrendsModel = {
	title: string;
	lines: { label: string; rows: { month: string; value: string; percent: number }[] }[];
}[];

export type PropertyKind = 'home' | 'sitemap' | 'search' | 'trends' | 'workflow' | '';

export type PropertyState = {
	title: string;
	marker: string;
	kind: PropertyKind;
	header: HeaderUiModel | null;
	/** Signed in only; set by the server on first paint. */
	user: HeaderUser | null;
	footer: FooterModel | null;
	breadcrumb: BreadcrumbModel | null;
	/** Page geo (`helpers/geo.ts`). Breadcrumb links are built from this. */
	geo: Record<string, unknown> | null;
	groups: LinkGroup[];
	states: PageLink[];
	articles: ArticleUiModel[];
	/** Listings matching the search, across every page. */
	articleTotalCount: number;
	filters: GroupDropdownField[];
	detail: PropertyDetailModel | null;
	/** Search page heading, e.g. "Homes for sale in Austin, TX". */
	heading: string | null;
	/** Google encoded polylines, one per ring, of the current geo. */
	/** Geo boundary key; the map loads the shape from /api/geo-boundary/:key. */
	boundaryKey: string | null;
	/** Point-of-interest search (a school, or `?poi[]=` a POI row: type 'poi'): pinned on the map. */
	poi: {
		name: string;
		/** A POI row's address ("Austin, TX 78701"); schools show their card instead. */
		address?: string;
		lat: number;
		lng: number;
		rating?: number;
		level?: string;
		districtName?: string;
		type?: string;
	} | null;
	market: MarketModel | null;
	trends: TrendsModel | null;
	nearby: LinkGroup[];
	/** Search page geo path: input of the aside's geo sections. */
	geoPath: string | null;
	/** Search list status (`sold` / `rental` / ''): with geoPath, the url a listing closes to. */
	status: string;
	geoSections: { [K in GeoSection]: GeoSectionEntry<K> };
	/** Workflow page: the saved state (`null`: nothing saved) of one workflow. */
	workflow: { id: string; saved: WorkflowState | null } | null;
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
	user: null,
	footer: null,
	breadcrumb: null,
	geo: null,
	groups: [],
	states: [],
	articles: [],
	articleTotalCount: 0,
	filters: [],
	detail: null,
	heading: null,
	boundaryKey: null,
	poi: null,
	market: null,
	trends: null,
	nearby: [],
	geoPath: null,
	status: '',
	geoSections: {
		schools: { url: null, done: false, model: null },
		places: { url: null, done: false, model: null },
		market: { url: null, done: false, model: null },
		forSale: { url: null, done: false, model: null },
		sold: { url: null, done: false, model: null },
	},
	workflow: null,
});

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
			if ('articleTotalCount' in data) {
				this.articleTotalCount = data.articleTotalCount ?? 0;
			}
			// New search (e.g. a chat link with filters): the filter bar follows it.
			if (Array.isArray(data.filters)) {
				this.filters = data.filters;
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
			if ('poi' in data) {
				this.poi = data.poi ?? null;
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
			if ('geoPath' in data) {
				this.geoPath = data.geoPath ?? null;
			}
			if ('status' in data) {
				this.status = data.status ?? '';
			}
		},
		/** One geo section call; skipped when `url` is already loaded or loading. A newer url wins; a failure can retry. */
		async loadGeoSection(section: GeoSection, url: string) {
			const entry = this.geoSections[section];
			if (entry.url === url) {
				return;
			}
			Object.assign(entry, { url, done: false, model: null });
			let model = null;
			let failed = false;
			try {
				const response = await fetch(url);
				failed = !response.ok;
				model = failed ? null : await response.json();
			} catch {
				failed = true;
			}
			if (entry.url === url) {
				// A failed call is not remembered: the same url can load again later (e.g. back to that listing).
				Object.assign(entry, { url: failed ? null : url, done: true, model });
			}
		},
		async loadPage(url: string) {
			const ui = await getJson<UiData>(url);
			if (!ui) {
				return null;
			}
			this.applyUi(ui);
			return ui;
		},
	},
});

/** Geo canvas feedback admin: records of one day, live status. Filled by REST + WebSocket. */
export const useAdminFeedbackStore = defineStore('adminFeedback', {
	state: () => ({
		records: [] as AdminRecord[],
		days: [] as string[],
		day: '',
		wsState: 'connecting' as 'connecting' | 'live' | 'down',
		pending: 0,
		lastFlush: null as string | null,
		engine: '',
	}),
	actions: {
		setRecords(records: AdminRecord[], day: string, days: string[]) {
			this.records = records;
			this.day = day;
			this.days = days;
		},
		addRecord(record: AdminRecord) {
			if (this.records.some((r) => r.id === record.id)) return;
			const day = record.ts.slice(0, 10);
			if (!this.days.includes(day)) this.days = [day, ...this.days].sort().reverse();
			// Viewing the newest day and a new (UTC) day starts: follow it live.
			if (this.day && day > this.day && this.days[1] === this.day) {
				this.day = day;
				this.records = [record];
				return;
			}
			if (this.day && day !== this.day) return;
			this.records = [record, ...this.records];
		},
		/** Apply an admin label: any mix of rating, note, resolved and wontfix. */
		applyLabel(
			id: string,
			l: { rating?: 'good' | 'bad'; note?: string; resolved?: boolean; wontfix?: boolean },
		) {
			this.records = this.records.map((r) =>
				r.id !== id
					? r
					: {
							...r,
							...(l.rating ? { rating: l.rating, labeledBy: 'admin' } : {}),
							// Resolved locks the note (same rule as applyLabels).
							...(l.note && !r.resolved ? { labelNote: l.note } : {}),
							...(l.resolved ? { resolved: true } : {}),
							...(l.wontfix === undefined ? {} : { wontfix: l.wontfix }),
						},
			);
		},
		applyStats(stats: { pending?: number; lastFlush?: string | null; engine?: string }) {
			this.pending = stats.pending ?? this.pending;
			this.lastFlush = stats.lastFlush ?? this.lastFlush;
			this.engine = stats.engine ?? this.engine;
		},
		/** Apply one WebSocket message. */
		onMessage(msg: { type: string; data: any }) {
			const d = msg.data;
			if (msg.type === 'hello') {
				this.applyStats(d.stats);
				// Day from the server's records, not the browser clock (time zones differ).
				const day = d.records[0]?.ts.slice(0, 10);
				if (!this.day || day === this.day) this.records = d.records;
				// Records that came between the REST load and this hello: oldest first.
				else for (const r of [...d.records].reverse()) this.addRecord(r);
			} else if (msg.type === 'record') {
				this.addRecord(d);
				this.pending++;
			} else if (msg.type === 'label') this.applyLabel(d.id, d);
			else if (msg.type === 'stats') this.applyStats(d);
			else if (msg.type === 'flushed') {
				this.pending = 0;
				this.lastFlush = new Date().toISOString();
			}
		},
	},
});
