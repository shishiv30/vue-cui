// @ts-nocheck
import { toPageGeo, getCountiesForSitemap, getStateFullName } from '../../helpers/geo.js';
import { getGeoData } from '../../data/index.js';
import { SITEMAP_BASE, sitemapBreadcrumb, sitemapUiData } from '../page/sitemapUi.js';

export default {
	name: 'property-sitemap-state',
	assetName: 'property',
	beforeGet: function (req, payload) {
		// Extract state code from path (e.g., /property/sitemap/ca -> ca)
		const pathMatch = req.path.match(/^\/property\/sitemap\/([a-z]{2})$/i);
		if (pathMatch) {
			return { stateCode: pathMatch[1].toUpperCase() };
		}
		return null;
	},
	get: async function (payload) {
		if (!payload?.stateCode) {
			throw new Error('State code is required');
		}

		const geoData = getGeoData();
		if (!geoData || !geoData.county) {
			throw new Error('Geo data not available');
		}

		const stateCode = payload.stateCode;
		const stateName = getStateFullName(stateCode) || stateCode;
		const countyLinks = getCountiesForSitemap(
			stateCode,
			SITEMAP_BASE,
			geoData.county,
			geoData.city,
		);

		// Breadcrumb: Home > Sitemap > geo parts
		const geo = toPageGeo({ state: stateCode, type: 'state' });
		const breadcrumb = sitemapBreadcrumb(geo);

		return sitemapUiData({
			title: `${stateName} Counties`,
			description: `Browse all counties in ${stateName}.`,
			breadcrumb,
			links: countyLinks,
			geo: geo,
		});
	},
};
