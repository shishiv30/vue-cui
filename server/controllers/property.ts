// @ts-nocheck
import { logStep } from './realestate.js';
import {
	getGeoPlaceName,
	getGeoByPath,
	getCityPath,
	findLocalGeo,
	getGeoIds,
	getNearbyCityLinks,
	getPathByGeo,
	getPropertyBreadcrumb,
	getStatesForSitemap,
	getZipcodesForSitemap,
	mapAddressToGeo,
} from '../../helpers/geo.js';
import { mapMarket } from '../../helpers/market.js';
import { getGeoData } from '../../data/index.js';
import { getGeoCityByIp } from '../../helpers/ip.js';
import { buildDetailSeo } from '../../helpers/article.js';
import { apiDataToUiData, uiPayloadToPayload } from '../page/mapProperty.js';
import { pageContext } from '../page/pageContext.js';
import {
	getNearbyForSaleHouseByLocation,
	getNearbySoldHouseByLocation,
	getPropertyHistoryById,
	getPropertyListingInfoById,
	searchHouse,
} from '../routes/api.soa.property.js';
import { getNearbyPlaces } from '../routes/api.soa.poi.js';
import { mapSOADataListToCards } from '../../helpers/article.js';
import { getBoundaryKey } from '../../helpers/geo.js';
import { getMarketData } from '../routes/api.soa.market.js';
import { getCitySchools, getNearbySchoolsByLocation } from '../routes/api.soa.school.js';
import { mapAssignedSchools, mapCitySchools, mapPlaces } from '../../helpers/property.js';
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
 * Market section and nearby links for a city / zip / nbhd page (DS-14). Runs after the id
 * lookup, in parallel with the listing search. No ids → no market and no `moreUrl`.
 */
async function getGeoSections(geo, geoIds) {
	const nearby = geo && geo.type !== 'state' && geo.type !== 'county' ? getNearbyGroups(geo) : [];
	if (!geoIds) {
		return { market: null, nearby, moreUrl: null, geo };
	}
	const geoPath = getPathByGeo(geo);
	return {
		// Page geo with upstream display names ("Round Rock", "Travis County").
		geo: geoIds.geo,
		market: mapMarket(await getMarketData(geoIds), geoIds.geo, `/property/${geoPath}`),
		nearby,
		// Below-fold sections load after mount from here (DS-15); only when the city is known.
		moreUrl: geoIds.cityId ? `/api/property/search/${geoPath}/more` : null,
	};
}

/**
 * Below-fold data for a geo search page (`GET /api/property/search/{geoPath}/more`, DS-15).
 * Unknown geo or no city id → `{ schools: null }`.
 */
export async function getSearchMore(geoPath) {
	const geo = getGeoByPath(String(geoPath || ''));
	// Not a place in local data → no upstream call (junk paths never reach geoarea).
	if (!findLocalGeo(geo, getGeoData())) {
		return { schools: null };
	}
	const geoIds = getGeoIds(geo, getGeoData());
	const schools = geoIds?.cityId ? mapCitySchools(await getCitySchools(geoIds.cityId)) : null;
	logStep('searchMore', { geoPath, cityId: geoIds?.cityId ?? null, schools: !!schools });
	return { schools };
}

/** Nearby listings → article cards (no `metadata`) without this property; none → null. */
function nearbyArticles(listings, propertyId, max = 6) {
	const others = (Array.isArray(listings) ? listings : []).filter(
		(item) => item?.mlsPublicRecordAssociation?.id !== propertyId,
	);
	const articles = mapSOADataListToCards(others).slice(0, max);
	return articles.length ? articles : null;
}

/**
 * Below-fold data for a property (`GET /api/property/detail/{propertyId}/more`, DS-16): one
 * primary-listing lookup (its address has lat / lng and the geo ids), then schools, places,
 * market and nearby homes in parallel. Each is null when empty. Unknown → null (route 404).
 */
export async function getDetailMore(propertyId) {
	const listing = await getPropertyListingInfoById(propertyId);
	const address = listing?.address;
	if (!address) {
		return null;
	}
	const { latitude: lat, longitude: lng } = address;
	const hasPoint = Boolean(lat && lng);
	const hasIds = Boolean(address.cityGeoId || address.countyGeoId);
	const [schoolsRaw, placesRaw, marketRaw, saleRaw, soldRaw] = await Promise.all([
		hasPoint ? getNearbySchoolsByLocation(`${lat},${lng}`) : null,
		hasPoint ? getNearbyPlaces(lat, lng) : null,
		hasIds
			? getMarketData({
					cityId: address.cityGeoId,
					zipcode: address.zipCode,
					nbhdId: address.neighborhoodMGeoId,
					countyId: address.countyGeoId,
				})
			: null,
		hasPoint ? getNearbyForSaleHouseByLocation({ lat, lng, size: 7 }) : null,
		hasPoint ? getNearbySoldHouseByLocation({ lat, lng, size: 6 }) : null,
	]);
	// Standard geo object from the listing address; the listing neighborhood is the M level.
	const geo = { ...mapAddressToGeo(address), neighborhood: address.neighborhoodM };
	const cityPath = geo.city && geo.state ? getCityPath(geo.city, geo.state) : '';
	const more = {
		schools: mapAssignedSchools(schoolsRaw),
		places: mapPlaces(placesRaw),
		market: mapMarket(marketRaw, geo, `/property/${cityPath}`),
		forSale: nearbyArticles(saleRaw?.listings, propertyId),
		sold: nearbyArticles(soldRaw, propertyId),
	};
	logStep('detailMore', {
		propertyId,
		hasPoint,
		hasIds,
		empty: Object.keys(more).filter((key) => !more[key]),
	});
	return more;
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
			getGeoSections(geo, geoIds),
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
				market: sections.market,
				// the map fetches the boundary itself (GET /api/geo-boundary/:key), only when shown
				boundaryKey: prId ? null : getBoundaryKey(geoIds?.geo ?? geo),
				nearby: sections.nearby,
				moreUrl: sections.moreUrl,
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
