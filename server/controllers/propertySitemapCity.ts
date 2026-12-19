// @ts-nocheck
import { getZipcodesForSitemap, getGeoByPath, toPageGeo } from '../../helpers/geo.js';
import { getGeoData } from '../../data/index.js';
import { SITEMAP_BASE, sitemapBreadcrumb, sitemapUiData } from '../page/sitemapUi.js';

export default {
	name: 'property-sitemap-city',
	assetName: 'property',
	beforeGet: function (req, payload) {
		// Extract state and city from path (e.g., /property/sitemap/ca/los-angeles)
		const pathMatch = req.path.match(/^\/property\/sitemap\/([a-z]{2})\/([^\/]+)$/i);
		if (pathMatch) {
			const stateCode = pathMatch[1].toUpperCase();
			const cityCode = pathMatch[2].replace(/-/g, ' ');
			return { stateCode, cityCode };
		}
		return null;
	},
	get: async function (payload) {
		if (!payload?.stateCode || !payload?.cityCode) {
			throw new Error('State code and city code are required');
		}

		const geoData = getGeoData();
		if (!geoData || !geoData.zipcode || !geoData.city) {
			throw new Error('Geo data not available');
		}

		const stateCode = payload.stateCode;
		const cityCode = payload.cityCode;

		// Find the city to get its full name
		const city = geoData.city.find(
			(c) =>
				c.state === stateCode &&
				c.city?.toLowerCase().replace(/\s+/g, '-') === cityCode.toLowerCase().replace(/\s+/g, '-'),
		);
		const cityName = city?.city || cityCode;

		// Get state name
		const geo = getGeoByPath(`${stateCode.toLowerCase()}`);
		const stateName = geo?.state || stateCode;

		const zipcodeLinks = getZipcodesForSitemap(cityName, stateCode, '/property', geoData.zipcode);

		// Breadcrumb: Home > Sitemap > geo parts
		const cityGeo = toPageGeo({ state: stateCode, city: cityName, type: 'city' });
		const breadcrumb = sitemapBreadcrumb(cityGeo);

		return sitemapUiData({
			title: `${cityName} Zipcodes`,
			description: `Browse all zipcodes in ${cityName}, ${stateName}.`,
			breadcrumb,
			links: zipcodeLinks,
			geo: cityGeo,
		});
	},
};
