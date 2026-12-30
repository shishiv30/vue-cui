import { defineStore } from 'pinia';
import type { AdminRecord } from '../../helpers/geoCanvas/adminStats';
import type { ArticleUiModel } from './components/articleModel';
import type { PropertyDetailModel } from './components/detailModel';
import type { GroupDropdownField } from './components/groupDropdownModel';
import type { HeaderUiModel, HeaderUser } from './components/headerModel';
import type { ListUiModel } from './components/listModel';
import { getJson, getResult, postJson } from './utils/fetchJson';
import { emit } from './utils/event';
import { newId } from './utils/newId';
import { showToast } from './components/toastModel';
import type { Result } from '../../helpers/types/result';
import type { Favorite, SavedSearch } from '../../helpers/types/user';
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
	/** Signed in only, on first paint; hearts read them from `useAccountStore`. */
	favoriteIds: string[] | null;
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
	/** Public GA4 id; empty: analytics off. Set by the server on first paint. */
	gaId: string;
	/** Flag name -> treatment, set by the server on first paint. Never passed to components. */
	flags: Record<string, string>;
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
	favoriteIds: null,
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
	gaId: '',
	flags: {},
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
			if (next.favoriteIds) useAccountStore().seedFavoriteIds(next.favoriteIds);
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

/** A `track` event of the account and lead actions. Never a name, address or id of a person. */
function track(event: string, data: Record<string, string> = {}) {
	emit('track', { component: 'account', event, data });
}

const SAVE_FAILED = "We couldn't save. Try again.";

export type LeadBody = {
	type: 'contact' | 'tour';
	name: string;
	email: string;
	phone: string;
	geoPath?: string;
};

const accountState = () => ({
	signInOpen: false,
	/** The action that asked for sign-in; it runs after it. */
	pending: null as null | (() => unknown),
	favoriteIds: [] as string[],
	favorites: [] as Favorite[],
	favoritesState: 'idle' as 'idle' | 'loading' | 'ready' | 'error',
	/** Favorites added since the list was read: it has no listing for them yet. */
	favoritesStale: false,
	/** The ids came with the page: the hearts need no read. */
	favoriteIdsGiven: false,
	/** Id -> wanted state of a call in flight. */
	favoriteBusy: {} as Record<string, boolean>,
	searches: null as SavedSearch[] | null,
	savedUrls: [] as string[],
	/** By property id, so a listing opened again cannot send twice. */
	leads: {} as Record<string, { key: string; sent: boolean; busy: boolean }>,
});

/** Favorite reads in flight, one per store. */
const favoriteReads = new WeakMap<object, Promise<void>>();

/**
 * Account actions: the sign-in dialog, favorites, saved searches, sent leads. Browser only, so
 * not part of the server page state. The user itself is `usePropertyStore().user`.
 * A password, code or token never enters this store.
 */
export const useAccountStore = defineStore('account', {
	state: accountState,
	actions: {
		/** Back to the start. Sent leads stay: they are never sent twice. */
		clear() {
			const leads = this.leads;
			this.$reset();
			this.leads = leads;
		},
		openSignIn() {
			this.pending = null;
			this.signInOpen = true;
		},
		closeSignIn() {
			this.pending = null;
			this.signInOpen = false;
		},
		/** Runs `action` now, or after sign-in. */
		requireSignIn(action: () => unknown) {
			if (usePropertyStore().user) {
				void action();
				return;
			}
			this.pending = action;
			this.signInOpen = true;
		},
		/** Signed in while the dialog may stay open; `finishSignIn` runs what waited. */
		startSession(user: HeaderUser) {
			const { pending, signInOpen } = this;
			this.clear();
			this.pending = pending;
			this.signInOpen = signInOpen;
			usePropertyStore().user = user;
			void this.loadFavorites();
		},
		finishSignIn() {
			const action = this.pending;
			this.closeSignIn();
			void action?.();
		},
		signedIn(user: HeaderUser) {
			this.startSession(user);
			this.finishSignIn();
		},
		async signOut() {
			const result = await postJson('/api/user/logout');
			if (!result.ok) {
				showToast("We couldn't log you out. Try again.");
				return false;
			}
			usePropertyStore().user = null;
			this.clear();
			return true;
		},
		/**
		 * Every call that needs a session goes through this. `null`: the session ended, the user
		 * is signed out. `retry`, for an action the user started, asks to sign in and runs after it;
		 * a background read passes none.
		 */
		async callSignedIn<T>(
			call: Promise<Result<T>>,
			retry?: () => unknown,
		): Promise<Result<T> | null> {
			const result = await call;
			if (result.ok || result.error.code !== 'login_required') return result;
			const store = usePropertyStore();
			// Once: a later call must not close the dialog an earlier one opened.
			if (store.user) {
				store.user = null;
				this.clear();
			}
			if (retry) this.requireSignIn(retry);
			return null;
		},
		seedFavoriteIds(ids: string[]) {
			this.favoriteIds = [...ids];
			this.favoriteIdsGiven = true;
		},
		/**
		 * Asked once, and not for hearts whose ids came with the page. `stale` wants the listings:
		 * it reads then, and again when something was added since.
		 */
		loadFavorites(stale = false): Promise<void> {
			if (!usePropertyStore().user) return Promise.resolve();
			const reading = favoriteReads.get(this);
			if (reading) return reading;
			if (!stale && this.favoriteIdsGiven && this.favoritesState === 'idle') {
				return Promise.resolve();
			}
			if (this.favoritesState === 'ready' && !(stale && this.favoritesStale)) {
				return Promise.resolve();
			}
			this.favoritesState = 'loading';
			const call = getResult<{ items: Favorite[] }>('/api/favorite/list');
			const read = this.callSignedIn(call).then((result) => {
				favoriteReads.delete(this);
				if (!result) return;
				if (!result.ok) {
					this.favoritesState = 'error';
					return;
				}
				this.favorites = result.data.items ?? [];
				const ids = new Set(this.favorites.map((item) => item.propertyId));
				// Calls still in flight win over the list.
				for (const [id, on] of Object.entries(this.favoriteBusy)) {
					if (on) ids.add(id);
					else ids.delete(id);
				}
				this.favoriteIds = [...ids];
				this.favoritesStale = false;
				this.favoritesState = 'ready';
			});
			favoriteReads.set(this, read);
			return read;
		},
		markFavorite(id: string, on: boolean) {
			const others = this.favoriteIds.filter((item) => item !== id);
			this.favoriteIds = on ? [...others, id] : others;
		},
		/** The heart flips at once and flips back when the call fails. */
		async setFavorite(id: string, on: boolean): Promise<void> {
			if (!usePropertyStore().user) {
				this.requireSignIn(() => this.setFavorite(id, true));
				return;
			}
			if (id in this.favoriteBusy) return;
			this.favoriteBusy[id] = on;
			this.markFavorite(id, on);
			void this.loadFavorites();
			const result = await this.callSignedIn(
				postJson(`/api/favorite/${on ? 'add' : 'remove'}`, { propertyId: id }),
				() => this.setFavorite(id, on),
			);
			delete this.favoriteBusy[id];
			if (!result) return;
			if (result.ok) {
				this.markFavorite(id, on);
				if (on) this.favoritesStale = true;
				track(on ? 'favorite_add' : 'favorite_remove');
				return;
			}
			this.markFavorite(id, !on);
			showToast(SAVE_FAILED);
		},
		async saveSearch(name: string, url: string): Promise<void> {
			if (!usePropertyStore().user) {
				this.requireSignIn(() => this.saveSearch(name, url));
				return;
			}
			if (this.savedUrls.includes(url)) return;
			this.savedUrls.push(url);
			const result = await this.callSignedIn(
				postJson('/api/search/save', { name: name.slice(0, 80), url }),
				() => this.saveSearch(name, url),
			);
			if (!result) return;
			if (result.ok || result.error.code === 'already_exists') {
				this.searches = null;
				showToast(result.ok ? 'Search saved' : 'You already saved this search.');
				if (result.ok) track('search_save');
				return;
			}
			this.savedUrls = this.savedUrls.filter((item) => item !== url);
			showToast(SAVE_FAILED);
		},
		/** `quiet`: a background read (the bookmark state), so an ended session opens no dialog. */
		async loadSearches(quiet = false): Promise<boolean> {
			const result = await this.callSignedIn(
				getResult<{ items: SavedSearch[] }>('/api/search/list'),
				quiet ? undefined : () => this.loadSearches(),
			);
			if (result?.ok) {
				this.searches = result.data.items ?? [];
				// Added to, not replaced: a save still on its way stays.
				const urls = this.searches.flatMap((item) => item.url || []);
				this.savedUrls = [...new Set([...this.savedUrls, ...urls])];
			}
			return !!result?.ok;
		},
		async removeSearch(searchId: string) {
			const before = this.searches ?? [];
			const removed = before.find((item) => item.searchId === searchId);
			if (!removed) return;
			this.searches = before.filter((item) => item !== removed);
			const result = await this.callSignedIn(postJson('/api/search/remove', { searchId }), () =>
				this.loadSearches(),
			);
			if (!result) return;
			if (result.ok) {
				this.savedUrls = this.savedUrls.filter((url) => url !== removed.url);
				return;
			}
			this.searches = before;
			showToast(SAVE_FAILED);
		},
		/** `null`: already sent or on its way. A retry after a failure keeps the key. */
		async sendLead(propertyId: string, body: LeadBody) {
			if (!this.leads[propertyId]) {
				this.leads[propertyId] = { key: newId(), sent: false, busy: false };
			}
			// Read back: writes to the object just assigned would not reach the UI.
			const lead = this.leads[propertyId];
			if (lead.sent || lead.busy) return null;
			lead.busy = true;
			const result = await postJson('/api/lead/send', { ...body, propertyId, key: lead.key });
			lead.busy = false;
			if (result.ok) {
				lead.sent = true;
				track('lead_send', { type: body.type });
			}
			return result;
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
