// @ts-nocheck
import { getCitiesForSitemap, getGeoByPath, toPageGeo } from '../../helpers/geo.js';
import { getGeoData } from '../../data/index.js';
import { SITEMAP_BASE, sitemapBreadcrumb, sitemapUiData } from '../page/sitemapUi.js';

export default {
	name: 'property-sitemap-county',
	assetName: 'property',
	beforeGet: function (req, payload) {
		// Extract state and county from path (e.g., /property/sitemap/ca/los-angeles_county)
		const pathMatch = req.path.match(/^\/property\/sitemap\/([a-z]{2})\/([^\/]+)_county$/i);
		if (pathMatch) {
			const stateCode = pathMatch[1].toUpperCase();
			const countyCode = pathMatch[2].replace(/-/g, ' ');
			return { stateCode, countyCode };
		}
		return null;
	},
	get: async function (payload) {
		if (!payload?.stateCode || !payload?.countyCode) {
			throw new Error('State code and county code are required');
		}

		const geoData = getGeoData();
		if (!geoData || !geoData.county || !geoData.city) {
			throw new Error('Geo data not available');
		}

		const stateCode = payload.stateCode;
		const countyCode = payload.countyCode.replace(/-/g, ' '); // Convert hyphens back to spaces

		// Find the county to get its full name
		// Match by countyCode (short name) or by converting county name
		const county = geoData.county.find(
			(c) =>
				c.state === stateCode &&
				(c.countyCode?.toLowerCase().trim() === countyCode.toLowerCase().trim() ||
					c.county
						?.replace(/\s+County$/i, '')
						.toLowerCase()
						.trim() === countyCode.toLowerCase().trim()),
		);
		const countyName = county?.county || `${countyCode} County`;

		// Get state name
		const geo = getGeoByPath(`${stateCode.toLowerCase()}`);
		const stateName = geo?.state || stateCode;

		const cityLinks = getCitiesForSitemap(
			countyName,
			stateCode,
			SITEMAP_BASE,
			geoData.city,
			geoData.zipcode,
		);

		// Breadcrumb: Home > Sitemap > geo parts
		const countyGeo = toPageGeo({ state: stateCode, county: countyName, type: 'county' });
		const breadcrumb = sitemapBreadcrumb(countyGeo);

		return sitemapUiData({
			title: `${countyName} Cities`,
			description: `Browse all cities in ${countyName}, ${stateName}.`,
			breadcrumb,
			links: cityLinks,
			geo: countyGeo,
		});
	},
};
