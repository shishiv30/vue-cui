import { getBreadcrumbByGeo } from '../../helpers/geo.js';
import type { Geo } from '../../helpers/types/geo.js';
import { footerData } from './footer.js';
import { headerData } from './header.js';
import { linksData } from './links.js';
import { pageContext } from './pageContext.js';

/** Base path of the sitemap pages. */
export const SITEMAP_BASE = '/property/sitemap';

/** Home (/property) > Sitemap > geo parts; the current item has no link. */
export function sitemapBreadcrumb(geo: Geo) {
	const links = getBreadcrumbByGeo(geo, SITEMAP_BASE).links;
	links[0] = { text: 'Home', href: '/property' };
	links.splice(1, 0, { text: 'Sitemap', href: SITEMAP_BASE });
	links[links.length - 1].href = '';
	return { links };
}

type LinkRow = { href?: string; text?: string; extra?: { href: string; text: string } };

export function sitemapUiData(input: {
	title: string;
	description: string;
	breadcrumb: unknown;
	links: LinkRow[];
	/** Standard geo object of the page (`helpers/geo.ts`), or omitted. */
	geo?: Geo | null;
}) {
	const context = pageContext(null);
	const links = linksData(input.links) as LinkRow[];
	return {
		seo: {
			title: input.title,
			h1: input.title,
			description: input.description,
		},
		httpHead: [] as unknown[],
		metadata: context.metadata,
		data: {
			...context.data,
			geo: input.geo ?? null,
			title: input.title,
			breadcrumb: input.breadcrumb,
			header: headerData(null),
			footer: footerData(null),
			links,
		},
	};
}
