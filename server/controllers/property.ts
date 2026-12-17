// @ts-nocheck
import { poiById } from '../utils/poiRows.js';
import { logStep } from './realestate.js';
import {
	getGeoPlaceName,
	getGeoByPath,
	findGeoByPath,
	findLocalGeo,
	getGeoIds,
	getNearbyCityLinks,
	getCityPath,
	getPathByGeo,
	getZipcodePath,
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
import { getImgCdnUrl, parseMapCoords } from '../../helpers/url.js';
import { getFilterByQuery, searchHeading } from '../../helpers/filter.js';
import {
	propertyListingHref,
	searchCanonicalPath,
	splitStatusFromGeoPath,
} from '../../helpers/routes/propertySpaRoutes.js';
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

/** Listing status in search-filter terms: rental, for sale (active / pending) or sold (anything else). */
function listingStatusOf(meta) {
	if (meta.isRental) {
		return 'rental';
	}
	const name = String(meta.listingStatus?.name || '').toUpperCase();
	return name && name !== 'ACTIVE' && name !== 'PENDING' ? 'sold' : '';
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

		// `/sold` and `/rentals` in the path are the status filter, not part of the geo.
		const split = splitStatusFromGeoPath(String(req.query.geoPath || ''));
		const geoPathRaw = split.geoPath;
		if (split.status) {
			req.query['propertyStatus[]'] = split.status;
		}
		if (geoPathRaw && geoPathRaw !== 'search') {
			geo = getGeoByPath(geoPathRaw);
			// A renamed duplicate city (`ca/lakeside-kern`): search by its real name, not the path.
			const local = geo?.type === 'city' && findGeoByPath(geoPathRaw, getGeoData());
			if (local?.name && local.city) geo.city = local.city;
		} else if ((req.query.ip || req.ip) && !prId && !parseMapCoords(req.query)) {
			const ip = req.query.ip || req.ip;
			geo = getGeoCityByIp(ip);
		}

		return {
			...payload,
			geo,
			prId,
			filter: getFilterByQuery(req.query),
			status: split.status || String(req.query['propertyStatus[]'] || ''),
			// `?poi[]=<id>`: a POI pack row (a workplace) pinned on the map and named in the heading.
			poiId: String([req.query['poi[]'] ?? req.query.poi ?? ''].flat()[0] || ''),
			// `/property/detail_<id>` page: the list beside it is the listing's zip (or city) + status.
			listingCity: !geo && !!prId && req.query.listingCity === 'true',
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
		let { geo, prId, filter } = uiPayloadToPayload(payload);
		let status = payload.status || '';
		let listingRaw = null;
		let historiesRaw = null;
		if (payload.listingCity) {
			// Listing first: its address decides the search geo (one extra upstream round trip).
			[listingRaw, historiesRaw] = await Promise.all([
				getPropertyListingInfoById(prId),
				getPropertyHistoryById(prId),
			]);
			const meta = apiDataToUiData(listingRaw, historiesRaw, null).detail?.metadata;
			// Zip search (smaller area, more likely to hold the listing); city when there is no zip.
			const listGeoPath = meta?.geo?.zipcode
				? getZipcodePath(meta.geo.zipcode, meta.geo.state)
				: meta?.geo?.city
					? getCityPath(meta.geo.city, meta.geo.state)
					: '';
			if (listGeoPath) {
				geo = getGeoByPath(listGeoPath);
				// path status (`/sold`) wins; else the listing's own status. URL filters stay.
				status = status || listingStatusOf(meta);
				filter = { ...filter, ...getFilterByQuery({ 'propertyStatus[]': status }) };
			}
		}
		// `/property/search?ne=..&sw=..&zoom=..`: no geo, the map viewport is the search.
		// A listing's `/search` tail is the same viewport search.
		const roam = !geo && filter?.maxLat !== undefined;
		const context = pageContext(geo ?? null);
		const welcomeImage = getImgCdnUrl(context.metadata.cdnHost, '/welcome.webp');

		// geoIds feed market, nearby links and schools (DS-15); ids stay server-side.
		// prId is the propertyId from `detail_<propertyId>`.
		const geoIds = getGeoIds(geo, getGeoData());
		const sections = getGeoSections(geo, geoIds);
		const fetchListing = prId && !listingRaw;
		// `?poi[]=`: a POI has no boundary (a school has one), so the geo or map search stays and
		// the POI is a pin + heading. A school search sets geo.poi itself.
		const poiRow = geo?.type !== 'school' && payload.poiId ? poiById(payload.poiId) : null;
		const poiPin = poiRow
			? { name: poiRow.name, lat: Number(poiRow.lat), lng: Number(poiRow.lng), type: 'poi' }
			: null;
		let nearbyRaw;
		[nearbyRaw, listingRaw, historiesRaw] = await Promise.all([
			geo || roam ? searchHouse(geo, filter) : Promise.resolve(null),
			fetchListing ? getPropertyListingInfoById(prId) : Promise.resolve(listingRaw),
			fetchListing ? getPropertyHistoryById(prId) : Promise.resolve(historiesRaw),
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
		// One url per listing, one per geo search (status, no filters).
		const canonical = prId
			? propertyListingHref(prId)
			: sections.geoPath
				? searchCanonicalPath(sections.geoPath, status)
				: null;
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
				heading: searchHeading({
					place,
					poi: (geo?.poi ?? poiPin)?.name,
					propertyTypes: filter?.propertyTypes,
					status,
				}),
				// the map fetches the boundary itself (GET /api/geo-boundary/:key), only when shown
				// a point-of-interest search (a school) has its own boundary, or none
				boundaryKey: geo?.poiBoundaryKey || getBoundaryKey(geoIds?.geo ?? geo),
				poi: geo?.poi ?? poiPin,
				nearby: sections.nearby,
				geoPath: sections.geoPath,
				// list status (`sold` / `rental` / ''): with geoPath, the search url a listing closes to
				status,
				canonical,
				// one field for every case that must stay out of the index (map viewport urls so far)
				robots: filter?.maxLat !== undefined ? 'noindex' : null,
				groups:
					!geo && !prId && !roam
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
