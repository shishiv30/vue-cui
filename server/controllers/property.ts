// @ts-nocheck
import { searchPoiById } from '../utils/poiRows.js';
import { logStep } from '../utils/requestLog.js';
import { sessionUserId } from '../middleware/session.js';
import {
	getGeoPlaceName,
	getGeoByPath,
	searchGeoByPath,
	searchCenterByGeo,
	searchCityNameByPath,
	searchGeoIdsByGeo,
	toPageGeo,
	getNearbyCityLinks,
	getCityPath,
	getZipcodePath,
	getPropertyBreadcrumb,
	getStatesForSitemap,
	getZipcodesForSitemap,
} from '../../helpers/geo.js';
import { getGeoData } from '../../data/index.js';
import {
	searchCityByIpInfo,
	searchIpInfoByIp,
	searchUnknownCityPointByIpInfo,
} from '../../helpers/ip.js';
import { searchGeoByPoint } from '../utils/searchGeoByPoint.js';
import { formatAddress } from '../../helpers/format.js';
import { buildDetailSeo } from '../../helpers/article.js';
import { apiDataToUiData, uiPayloadToPayload } from '../page/mapProperty.js';
import { pageContext } from '../page/pageContext.js';
import { soa } from '../soa/index.js';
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
import { parseLink } from '../../helpers/searchLink.js';
import { filterFields as buildFilterFields } from '../page/filter.js';

/**
 * Nearby links for a city / zip / nbhd page, from local geo data only: geo info + filter, never
 * an id (rule: nearby is fetched by geo, an instance by its id). Not in local data → [].
 */
function getNearbyGroups(geo) {
	const data = getGeoData();
	const center = searchCenterByGeo(geo, data);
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
	// The page geo, with upstream display names ("Round Rock", "Travis County").
	const named = toPageGeo(geo, getGeoData());
	return {
		geo: named,
		nearby,
		geoPath: named?.path || null,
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
		let ipPoint;
		const prId = req.query.id || req.query.prId;

		// The path of the search link: its place, and `/sold` or `/rentals` as the status filter.
		const geoPath = String(req.query.geoPath || '').replace(/^\/+|\/+$/g, '');
		const link = geoPath ? parseLink(`/property/${geoPath}`) : null;
		// Old and indexed urls that are not a link (`tx/austin/foo`) must not get worse: read loosely.
		const loose = link ? null : splitStatusFromGeoPath(geoPath);
		const place = link ? link.geo?.path : loose.geoPath;
		const pathStatus = link ? link.filter.propertyStatus : loose.status;
		if (pathStatus) {
			req.query['propertyStatus[]'] = pathStatus;
		}
		if (place && place !== 'search') {
			geo = getGeoByPath(place);
			// A renamed duplicate city (`ca/lakeside-kern`): search by its real name, not the path.
			const local = geo?.type === 'city' && searchGeoByPath(place, getGeoData());
			if (local?.name && local.city) geo.city = local.city;
			// Links made before `City` was kept (`ok/oklahoma`) still open Oklahoma City.
			if (geo?.city) geo.city = searchCityNameByPath(geo.city, geo.state, getGeoData());
		} else if (!link?.item && (req.query.ip || req.ip) && !prId && !parseMapCoords(req.query)) {
			const info = searchIpInfoByIp(req.query.ip || req.ip);
			geo = searchCityByIpInfo(info);
			ipPoint = searchUnknownCityPointByIpInfo(info);
		}

		return {
			...payload,
			// From the session only (it replaces any `?signedIn`): search results need a sign-in.
			signedIn: !!sessionUserId(req),
			geo,
			ipPoint,
			prId,
			filter: getFilterByQuery(req.query),
			status: pathStatus || String(req.query['propertyStatus[]'] || ''),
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
		if (payload.ipPoint) {
			// The IP's city name is not one of ours: use the city whose boundary holds its point.
			const found = await searchGeoByPoint(payload.ipPoint.lat, payload.ipPoint.lng);
			geo = (found?.exact && found.city) || geo;
		}
		let listing = null;
		let history = null;
		if (payload.listingCity) {
			// Listing first: its address decides the search geo (one extra upstream round trip).
			[listing, history] = await Promise.all([
				soa.listing.searchListingById(prId),
				soa.listing.searchHistoryById(prId),
			]);
			const meta = apiDataToUiData(listing, history, null).detail?.metadata;
			// Zip search (smaller area, more likely to hold the listing); city when there is no zip.
			const listGeoPath = meta?.geo?.zipcode
				? getZipcodePath(meta.geo.zipcode, meta.geo.state)
				: meta?.geo?.city
					? getCityPath(meta.geo.city, meta.geo.state)
					: '';
			if (listGeoPath) {
				geo = getGeoByPath(listGeoPath);
				// zip search with no default filter: the path status (`/sold`) and the url query only
			}
		}
		// `/property/search?ne=..&sw=..&zoom=..`: no geo, the map viewport is the search.
		// A listing's `/search` tail is the same viewport search.
		const roam = !geo && !!filter?.box;
		const context = pageContext(geo ?? null);
		const welcomeImage = getImgCdnUrl(context.metadata.cdnHost, '/welcome.webp');

		// geoIds feed market, nearby links and schools (DS-15); ids stay server-side.
		// prId is the propertyId from `detail_<propertyId>`.
		const geoIds = searchGeoIdsByGeo(geo, getGeoData());
		const sections = getGeoSections(geo, geoIds);
		const fetchListing = prId && !listing;
		// `?poi[]=`: a POI has no boundary (a school has one), so the geo or map search stays and
		// the POI is a pin + heading. A school search sets geo.poi itself.
		const poiRow = geo?.type !== 'school' && payload.poiId ? searchPoiById(payload.poiId) : null;
		// "1 Main St, Austin, TX 78701"; "Near 1 Main St, …" when the source had no street line
		// (filled by scripts/sync-poi-anchors.mjs); city only when nothing is near.
		const poiPin = poiRow
			? {
					name: poiRow.name,
					address: formatAddress(poiRow.address, poiRow.city, poiRow.state, poiRow.zip),
					lat: Number(poiRow.lat),
					lng: Number(poiRow.lng),
					type: 'poi',
				}
			: null;
		let nearby;
		[nearby, listing, history] = await Promise.all([
			payload.signedIn === true && (geo || roam)
				? soa.listing.searchListingsByGeo(geo, filter)
				: Promise.resolve(null),
			fetchListing ? soa.listing.searchListingById(prId) : Promise.resolve(listing),
			fetchListing ? soa.listing.searchHistoryById(prId) : Promise.resolve(history),
		]);

		const { detail, articles, articleTotalCount } = apiDataToUiData(listing, history, nearby);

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
					propertyTypes: filter?.propertyType,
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
				robots: filter?.box ? 'noindex' : null,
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
