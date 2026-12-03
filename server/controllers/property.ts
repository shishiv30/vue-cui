// @ts-nocheck
import { logStep } from './realestate.js';
import {
	getGeoPlaceName,
	getGeoByPath,
	findLocalGeo,
	getGeoIds,
	getNearbyCityLinks,
	getPathByGeo,
	getPropertyBreadcrumb,
	getStatesForSitemap,
	getZipcodesForSitemap,
} from '../../helpers/geo.js';
import { getGeoData } from '../../data/index.js';
import { getGeoCityByIp } from '../../helpers/ip.js';
import { buildDetailSeo } from '../../helpers/article.js';
import { apiDataToUiData, uiPayloadToPayload } from '../page/mapProperty.js';
import { pageContext } from '../page/pageContext.js';
import {
	getPropertyHistoryById,
	getPropertyListingInfoById,
	searchHouse,
} from '../routes/api.soa.property.js';
import { getBoundaryKey } from '../../helpers/geo.js';
import { headerData } from '../page/header.js';
import { footerData } from '../page/footer.js';
import { getImgCdnUrl } from '../../helpers/url.js';
import { getFilterByQuery } from '../../helpers/filter.js';
import { filterFields as buildFilterFields } from '../page/filter.js';

/**
 * Nearby links for a city / zip / nbhd page, from local geo data only: geo info + filter, never
 * an id (rule: nearby is fetched by geo, an instance by its id). Not in local data → [].
 */
function getNearbyGroups(geo) {
	const data = getGeoData();
	const center = findLocalGeo(geo, data);
	if (!center) {
		return [];
	}
	return [
		{ title: 'Nearby cities', links: getNearbyCityLinks(center, data.city, '/property') },
		{
			title: `ZIP codes in ${center.city}`,
			links: getZipcodesForSitemap(center.city, center.state, '/property', data.zipcode),
		},
	].filter((group) => group.links.length);
}

/**
 * Nearby links and the geo path of a city / zip / nbhd page (DS-14). Below-fold geo sections
 * (market, schools) load on the client from `geoPath` when they scroll into view.
 */
function getGeoSections(geo, geoIds) {
	const nearby = geo && geo.type !== 'state' && geo.type !== 'county' ? getNearbyGroups(geo) : [];
	const named = geoIds?.geo ?? geo;
	return {
		// Page geo with upstream display names ("Round Rock", "Travis County").
		geo: named,
		nearby,
		geoPath: named ? getPathByGeo(named) || null : null,
	};
}

function getSeo(geo, placeName) {
	const place = placeName || 'Property';
	const typePart = geo && geo.type ? `${geo.type} ` : '';
	const desc = `Search results at ${place} ${typePart}page`.trim();
	return {
		title: `Search results at ${place}`.trim(),
		description: desc,
		desc,
		keywords: `${place}, real estate, property`,
	};
}

export default {
	name: 'property',
	beforeGet: function (req, payload) {
		let geo;
		const prId = req.query.id || req.query.prId;

		const geoPathRaw = String(req.query.geoPath || '').replace(/^\/+|\/+$/g, '');
		if (geoPathRaw && geoPathRaw !== 'search') {
			geo = getGeoByPath(geoPathRaw);
		} else if ((req.query.ip || req.ip) && !prId) {
			const ip = req.query.ip || req.ip;
			geo = getGeoCityByIp(ip);
		}

		return {
			...payload,
			geo,
			prId,
			filter: getFilterByQuery(req.query),
		};
	},
	preload: function (_req, model) {
		const href = model?.data?.metadata?.welcomeImage;
		if (!href) {
			return null;
		}
		return [{ as: 'image', href }];
	},
	get: async function (payload) {
		const { geo, prId, filter } = uiPayloadToPayload(payload);
		const context = pageContext(geo ?? null);
		const welcomeImage = getImgCdnUrl(context.metadata.cdnHost, '/welcome.webp');

		// geoIds feed market, nearby links and schools (DS-15); ids stay server-side.
		// prId is the propertyId from `detail_<propertyId>`.
		const geoIds = getGeoIds(geo, getGeoData());
		let [nearbyRaw, listingRaw, historiesRaw, sections] = await Promise.all([
			geo ? searchHouse(geo, filter) : Promise.resolve(null),
			prId ? getPropertyListingInfoById(prId) : Promise.resolve(null),
			prId ? getPropertyHistoryById(prId) : Promise.resolve(null),
			Promise.resolve(getGeoSections(geo, geoIds)),
		]);

		const { detail, articles, articleTotalCount } = apiDataToUiData(
			listingRaw,
			historiesRaw,
			nearbyRaw,
		);

		const filterFields = buildFilterFields(filter);
		const header = headerData();
		const footer = footerData();
		const place = geo ? getGeoPlaceName(sections.geo || geo) : '';
		const seoSource = buildDetailSeo(detail) || getSeo(geo, place);
		const title = seoSource.title || 'Property';
		const description = seoSource.description || seoSource.desc || '';

		return {
			seo: {
				title,
				h1: title,
				description,
			},
			httpHead: welcomeImage ? [{ rel: 'preload', as: 'image', href: welcomeImage }] : [],
			metadata: {
				...context.metadata,
				welcomeImage,
			},
			data: {
				...context.data,
				detail,
				articles,
				articleTotalCount,
				filters: filterFields,
				heading: place ? `Homes for sale in ${place}` : null,
				// the map fetches the boundary itself (GET /api/geo-boundary/:key), only when shown
				boundaryKey: getBoundaryKey(geoIds?.geo ?? geo),
				nearby: sections.nearby,
				geoPath: sections.geoPath,
				groups:
					!geo && !prId
						? [{ title: 'Browse by state', links: getStatesForSitemap('/property') }]
						: [],
				header,
				footer,
				breadcrumb: detail?.metadata?.geo
					? getPropertyBreadcrumb(detail.metadata.geo, getGeoData(), detail.title)
					: geo
						? getPropertyBreadcrumb(geo, getGeoData())
						: null,
			},
		};
	},
};
