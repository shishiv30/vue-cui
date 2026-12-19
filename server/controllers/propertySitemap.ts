// @ts-nocheck
import { getStatesForSitemap } from '../../helpers/geo.js';
import { SITEMAP_BASE, sitemapUiData } from '../page/sitemapUi.js';

export default {
	name: 'property-sitemap',
	assetName: 'property',
	get: async function () {
		const stateLinks = getStatesForSitemap(SITEMAP_BASE);
		const breadcrumb = {
			links: [
				{ text: 'Home', href: '/property' },
				{ text: 'Sitemap', href: '' },
			],
		};
		return sitemapUiData({
			title: 'States Sitemap',
			description: 'Browse all states.',
			breadcrumb,
			links: stateLinks,
		});
	},
};
