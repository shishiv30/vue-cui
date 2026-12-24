import type { Request, Response } from 'express';
import { logStep } from './requestLog.js';
import home from '../controllers/home.js';
import trends from '../controllers/trends.js';
import property from '../controllers/property.js';
import propertySitemap from '../controllers/propertySitemap.js';
import propertySitemapState from '../controllers/propertySitemapState.js';
import propertySitemapCounty from '../controllers/propertySitemapCounty.js';
import propertySitemapCity from '../controllers/propertySitemapCity.js';
import { matchPropertySpaRoute } from '../../helpers/routes/propertySpaRoutes.js';
import { parseLink } from '../../helpers/searchLink.js';
import { searchDefinitionById } from '../routes/api.workflow.js';
import { workflowStore } from './workflowStore.js';
import { footerData } from '../page/footer.js';
import { CACHE_CONTROL } from './cacheControl.js';

type PageConfig = {
	beforeGet?: (req: Request, payload: Request['query']) => Request['query'];
	get: (payload: Request['query']) => Promise<Record<string, unknown>>;
};

type ClassifiedSitemap = {
	action: 'sitemap';
	config: PageConfig;
	heading: string;
};

type ClassifiedHome = {
	action: 'home';
	config: PageConfig;
	heading: string;
};

type ClassifiedSearch = {
	action: 'search';
	config: PageConfig;
	heading: string;
	spa: NonNullable<ReturnType<typeof matchPropertySpaRoute>>;
};

type ClassifiedTrends = {
	action: 'trends';
	config: PageConfig;
	heading: string;
};

type ClassifiedPage = ClassifiedHome | ClassifiedTrends | ClassifiedSitemap | ClassifiedSearch;

type Classified = ClassifiedSitemap | ClassifiedSearch | { action: 'redirect' };

function normalizePath(path: string | undefined) {
	if (!path) return '';
	if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
	return path;
}

function linkRows(component: { data?: { href?: string; text?: string }[] } | undefined) {
	const data = component?.data;
	if (!Array.isArray(data)) return [];
	return data.map((link) => ({
		href: link?.href || '',
		text: link?.text || '',
	}));
}

export function classifyPropertySitemapPath(
	path: string,
): ClassifiedSitemap | { action: 'redirect' } | null {
	const pagePath = normalizePath(path);
	if (pagePath === '/property' || pagePath === '/property/sitemap') {
		return { action: 'sitemap', config: propertySitemap as PageConfig, heading: '' };
	}
	if (/^\/property\/sitemap\/[a-z]{2}$/i.test(pagePath)) {
		return { action: 'sitemap', config: propertySitemapState as PageConfig, heading: 'Counties' };
	}
	if (/^\/property\/sitemap\/[a-z]{2}\/[^/]+_county$/i.test(pagePath)) {
		return { action: 'sitemap', config: propertySitemapCounty as PageConfig, heading: 'Cities' };
	}
	if (/^\/property\/sitemap\/[a-z]{2}\/[^/]+$/i.test(pagePath)) {
		return { action: 'sitemap', config: propertySitemapCity as PageConfig, heading: 'Zipcodes' };
	}
	return null;
}

export function classifyPropertySearchPath(path: string): ClassifiedSearch | null {
	const pagePath = normalizePath(path);
	if (pagePath === '/property/search') {
		return {
			action: 'search',
			config: property as PageConfig,
			heading: '',
			spa: { id: 'search', params: {} },
		};
	}
	const spa = matchPropertySpaRoute(pagePath);
	if (spa && (spa.id === 'geo' || spa.id === 'detail')) {
		return { action: 'search', config: property as PageConfig, heading: '', spa };
	}
	return null;
}

/** `/property/trends/<state>/<place>` → trends config, else null. */
export function classifyPropertyTrendsPath(path: string): ClassifiedTrends | null {
	const spa = matchPropertySpaRoute(normalizePath(path));
	return spa?.id === 'trends'
		? { action: 'trends', config: trends as PageConfig, heading: '' }
		: null;
}

export function classifyPropertyPath(path: string): Classified | null {
	return classifyPropertySitemapPath(path) ?? classifyPropertySearchPath(path);
}

/** Server filter fields → GroupDropdown fields (the state the client hydrates). */
export function toDropdownFields(
	component: { data?: { fields?: Record<string, unknown>[] } } | undefined,
) {
	const fields = component?.data?.fields;
	if (!Array.isArray(fields)) return [];
	return fields.map((field) => {
		if (field.type === 'range') {
			const stops = String(field.stops).split(',');
			const stopValue = (index: unknown) => {
				const stop = stops[Number(index)];
				return stop === undefined || stop.startsWith('no_') ? '' : stop;
			};
			return {
				id: field.id,
				type: 'range',
				label: field.label,
				format: field.format === 'count' ? 'number' : field.format,
				stops: field.stops,
				ranger: field.ranger,
				value: [stopValue(field.minIndex), stopValue(field.maxIndex)],
			};
		}
		const options = Array.isArray(field.options)
			? (field.options as Record<string, unknown>[])
			: [];
		return {
			id: field.id,
			type: field.type,
			label: field.label,
			cols: field.cols,
			options: options.map((option) => ({
				value: field.id === 'tags' ? option.name : option.value,
				label: option.label,
				checked: option.checked,
				disabled: option.disabled,
			})),
		};
	});
}

function toPageState(classified: ClassifiedPage, data: Record<string, unknown> | undefined) {
	const groups: {
		title: string;
		links: { href: string; text: string; extra?: { href: string; text: string } }[];
	}[] = [];
	const zipcodes = data?.zipcodesComponent as
		{ data?: { href?: string; text?: string }[] } | undefined;
	const neighborhoods = data?.neighborhoodsComponent as
		{ data?: { href?: string; text?: string }[] } | undefined;
	const links = data?.linksComponent as { data?: { href?: string; text?: string }[] } | undefined;
	const uiLinks = (
		data?.data as
			| { links?: { href?: string; text?: string; extra?: { href: string; text: string } }[] }
			| undefined
	)?.links;
	if (zipcodes) {
		groups.push({ title: 'Zipcodes', links: linkRows(zipcodes) });
	}
	if (neighborhoods) {
		groups.push({ title: 'Neighborhoods', links: linkRows(neighborhoods) });
	}
	if (Array.isArray(uiLinks)) {
		groups.push({
			title: classified.heading,
			links: uiLinks.map((link) => ({
				href: link?.href || '',
				text: link?.text || '',
				...(link?.extra ? { extra: link.extra } : {}),
			})),
		});
	} else if (links) {
		groups.push({ title: classified.heading, links: linkRows(links) });
	}

	const headerComponent = data?.headerComponent as { data?: unknown } | undefined;
	const footerComponent = data?.footerComponent as { data?: unknown } | undefined;
	const articleComponent = data?.articleComponent as { data?: unknown[] } | undefined;
	const filterComponent = data?.filterComponent as
		{ data?: { fields?: Record<string, unknown>[] } } | undefined;
	const ui =
		data?.seo && data?.metadata && data?.data
			? (data as {
					seo: { title?: string; h1?: string; description?: string };
					httpHead?: unknown[];
					metadata: Record<string, unknown>;
					data: Record<string, unknown>;
				})
			: null;

	const seoTitle = (data?.seo as { title?: string } | undefined)?.title;
	const title = ui?.seo?.title || (data?.title as string) || seoTitle || 'Property';
	const kind = classified.action === 'sitemap' ? 'sitemap' : classified.action;
	const pageData = ui?.data;
	const geoPage = classified.action === 'search' || classified.action === 'trends';
	const page = {
		title,
		marker: 'vue-property',
		kind,
		header: pageData?.header ?? headerComponent?.data ?? null,
		footer: pageData?.footer ?? footerComponent?.data ?? null,
		breadcrumb: pageData?.breadcrumb ?? data?.breadcrumb ?? null,
		// A config may send its own groups (home); otherwise they come from the link components.
		groups:
			classified.action === 'search' || classified.action === 'trends'
				? []
				: ((pageData?.groups as typeof groups | undefined) ?? groups),
		articles:
			classified.action === 'search'
				? ((pageData?.articles as unknown[]) ?? articleComponent?.data ?? [])
				: [],
		articleTotalCount:
			classified.action === 'search' ? Number(pageData?.articleTotalCount) || 0 : 0,
		filters:
			classified.action === 'search'
				? toDropdownFields({
						data: {
							fields:
								(pageData?.filters as Record<string, unknown>[]) ?? filterComponent?.data?.fields,
						},
					})
				: [],
		detail: classified.action === 'search' ? (pageData?.detail ?? data?.detail ?? null) : null,
		heading: classified.action === 'search' ? (pageData?.heading ?? null) : null,
		boundaryKey:
			classified.action === 'search' ? ((pageData?.boundaryKey as string) ?? null) : null,
		poi: classified.action === 'search' ? (pageData?.poi ?? null) : null,
		market: geoPage ? (pageData?.market ?? null) : null,
		trends: classified.action === 'trends' ? (pageData?.trends ?? null) : null,
		nearby: geoPage ? (pageData?.nearby ?? []) : [],
		geoPath: classified.action === 'search' ? ((pageData?.geoPath as string) ?? null) : null,
		// `<link rel="canonical">` path; the SSR shell falls back to the request path without query.
		canonical: (pageData?.canonical as string) || null,
		// `noindex` for urls that must stay out of the index; the SSR shell adds the robots meta.
		robots: (pageData?.robots as string) || null,
		status: classified.action === 'search' ? ((pageData?.status as string) ?? '') : '',
		// Page geo (type decides which aside geo sections the upstream supports).
		geo:
			classified.action === 'search' ? ((pageData?.geo as Record<string, unknown>) ?? null) : null,
	};
	const description =
		ui?.seo?.description ||
		(data?.seo as { desc?: string; description?: string } | undefined)?.description ||
		(data?.seo as { desc?: string } | undefined)?.desc ||
		'';
	const uiData = ui
		? {
				...ui,
				data: {
					...ui.data,
					kind: page.kind,
					groups: page.groups,
					articles: page.articles,
					articleTotalCount: page.articleTotalCount,
					filters: page.filters,
					detail: page.detail,
					heading: page.heading,
					boundaryKey: page.boundaryKey,
					poi: page.poi,
					market: page.market,
					trends: page.trends,
					nearby: page.nearby,
					geoPath: page.geoPath,
					status: page.status,
					header: page.header,
					footer: page.footer,
					breadcrumb: page.breadcrumb,
				},
			}
		: null;
	return {
		...page,
		uiData: uiData ?? {
			seo: {
				title,
				h1: title,
				description,
			},
			httpHead: [],
			metadata: {
				appHost: data?.appHost ?? '',
				cdnHost: data?.cdnHost ?? '',
			},
			data: {
				geo: data?.geo ?? null,
				kind: page.kind,
				header: page.header,
				footer: page.footer,
				breadcrumb: page.breadcrumb,
				groups: page.groups,
				articles: page.articles,
				articleTotalCount: page.articleTotalCount,
				filters: page.filters,
				detail: page.detail,
				heading: page.heading,
				boundaryKey: page.boundaryKey,
				poi: page.poi,
				market: page.market,
				trends: page.trends,
				nearby: page.nearby,
				geoPath: page.geoPath,
			},
		},
	};
}

async function loadClassified(req: Request, classified: ClassifiedPage) {
	if (classified.action === 'search') {
		if (classified.spa.id === 'geo') {
			const tail = String(classified.spa.params.tail || '');
			// `/detail_<id>[/search][/sold|/rentals]`: the listing plus the search beside it.
			// A place in front is an old form (the page 301s it first); it stays the listing's geo.
			const at = tail.toLowerCase().lastIndexOf('/detail_');
			const listing = at < 0 ? null : parseLink(`/property${tail.slice(at)}`);
			if (listing?.item) {
				const geoPath = tail.slice(0, at).replace(/^\/+/, '');
				req.query.prId = listing.item;
				req.query.geoPath = listing.roam ? 'search' : geoPath;
				if (listing.filter.propertyStatus) {
					req.query['propertyStatus[]'] = listing.filter.propertyStatus;
				}
				if (!geoPath && !listing.roam) {
					req.query.listingCity = 'true';
				}
			} else {
				req.query.geoPath = tail;
			}
		}
		if (req.query.id && !req.query.prId) {
			req.query.prId = req.query.id;
		}
	}

	let payload = req.query;
	if (classified.config.beforeGet) {
		payload = classified.config.beforeGet(req, payload);
	}
	logStep('property.payload', {
		path: req.path,
		action: classified.action,
		geoPath: payload.geoPath,
		prId: payload.prId,
	});
	const data = await classified.config.get(payload);
	logStep('property.get', { keys: data ? Object.keys(data) : [] });
	const state = toPageState(classified, data);
	logStep('property.page', {
		kind: state.kind,
		title: state.title,
	});
	return { action: 'page' as const, state };
}

/** Home `/` page state; `/api/home` returns its `uiData` for client navigation. */
export async function loadHomePageState(req: Request) {
	return loadClassified(req, {
		action: 'home',
		config: home as PageConfig,
		heading: 'Homes by state',
	});
}

export async function loadPropertySitemapPageState(req: Request) {
	const classified = classifyPropertySitemapPath(req.path);
	if (!classified) return null;
	if (classified.action === 'redirect') return classified;
	return loadClassified(req, classified);
}

export async function loadPropertySearchPageState(req: Request) {
	const classified = classifyPropertySearchPath(req.path);
	if (!classified) return null;
	return loadClassified(req, classified);
}

export async function loadPropertyPageState(req: Request) {
	const classified = classifyPropertyPath(req.path);
	if (!classified) return null;
	if (classified.action === 'redirect') return classified;
	return loadClassified(req, classified);
}

/** Trends `/property/trends/<state>/<place>`; `/api/...` returns its `uiData` for client navigation. */
export async function loadPropertyTrendsPageState(req: Request) {
	const classified = classifyPropertyTrendsPath(req.path);
	if (!classified) return null;
	return loadClassified(req, classified);
}

/**
 * Workflow `/workflow/<id>`: the saved state of this session is in the first HTML. Private and
 * never indexed. Unknown id: null (404).
 */
export function loadWorkflowPageState(req: Request, res: Response) {
	const definition = searchDefinitionById(req.path.match(/^\/workflow\/([^/]+)\/?$/)?.[1]);
	if (!definition) return null;
	const { id } = definition;
	const { session, sessionID } = req as Request & { session?: object; sessionID: string };
	const saved = session ? workflowStore.get(sessionID, id) : null;
	logStep('workflow.page', { id, found: !!saved });
	res.set('Cache-Control', CACHE_CONTROL.PRIVATE_PAGE);
	return {
		action: 'page' as const,
		state: {
			title: 'Demo',
			kind: 'workflow' as const,
			canonical: `/workflow/${id}`,
			robots: 'noindex, nofollow',
			footer: footerData(null),
			workflow: { id, saved },
		},
	};
}
