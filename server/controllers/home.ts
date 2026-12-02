// @ts-nocheck
import { getStatesForSitemap } from '../../helpers/geo.js';
import homeText from '../../data/comps/home.js';
import { linksData } from '../page/links.js';
import { sitemapUiData } from '../page/sitemapUi.js';

/** Home `/`: local data only, zero upstream calls. Groups: popular cities, then all states. */
export default {
	name: 'home',
	get: async function () {
		const ui = sitemapUiData({
			title: homeText.hero.title,
			description: 'Search homes for sale by state, city, ZIP code and neighborhood.',
			breadcrumb: null,
			links: getStatesForSitemap('/property'),
		});
		ui.data.groups = [
			{ title: homeText.popular.title, links: linksData(homeText.popular.links) },
			{ title: 'Homes by state', links: ui.data.links },
		];
		return ui;
	},
};
