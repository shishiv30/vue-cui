// @ts-nocheck
import {
	searchCenterByGeo,
	searchGeoIdsByGeo,
	getPropertyBreadcrumb,
	toPageGeo,
	getGeoByPath,
	getNearbyCityLinks,
} from '../../helpers/geo.js';
import { mapMarket, mapTrends } from '../../helpers/market.js';
import { getGeoData } from '../../data/index.js';
import { footerData } from '../page/footer.js';
import { headerData } from '../page/header.js';
import { pageContext } from '../page/pageContext.js';
import { soa } from '../soa/index.js';
import { logStep } from '../utils/requestLog.js';

/** Nearby cities from local geo data only (never by id). Not in local data → []. */
function nearbyGroups(geo) {
	const data = getGeoData();
	const center = searchCenterByGeo(geo, data);
	const links = center ? getNearbyCityLinks(center, data.city, '/property/trends') : [];
	return links.length ? [{ title: 'Nearby cities', links }] : [];
}

/**
 * Market trends `/property/trends/<state>/<place>`: tiles + 6-month bars from one market call.
 * Unknown geo or no market data → page 200 with the sections hidden.
 */
export default {
	name: 'trends',
	assetName: 'property',
	beforeGet: function (req, payload) {
		const geoPath = req.path.replace(/^\/property\/trends\//, '').replace(/\/+$/, '');
		return { ...payload, geoPath };
	},
	get: async function (payload) {
		const geo = getGeoByPath(String(payload.geoPath || ''));
		const geoIds = geo ? searchGeoIdsByGeo(geo, getGeoData()) : null;
		const data = geoIds ? await soa.market.searchMarketByGeo(geoIds) : null;
		const pageGeo = toPageGeo(geo, getGeoData());
		const geoPath = pageGeo?.path ?? '';
		const market = data ? mapMarket(data, pageGeo, `/property/${geoPath}`) : null;
		const trends = data ? mapTrends(data, pageGeo) : null;
		logStep('trends.map', { geoPath, market: !!market, trends: trends?.length ?? 0 });
		const name = pageGeo?.neighborhood || pageGeo?.zipcode || pageGeo?.city || pageGeo?.state;
		const title = market?.title || (name ? `Market trends in ${name}` : 'Market trends');
		const context = pageContext(pageGeo);
		return {
			seo: {
				title,
				h1: title,
				description: name
					? `Median list price, days on market, price per sq ft and inventory trends in ${name}.`
					: 'Housing market trends.',
			},
			httpHead: [],
			metadata: context.metadata,
			data: {
				...context.data,
				header: headerData(),
				footer: footerData(),
				breadcrumb: pageGeo ? getPropertyBreadcrumb(pageGeo, getGeoData()) : null,
				market,
				trends,
				nearby: geo && geo.type !== 'state' && geo.type !== 'county' ? nearbyGroups(geo) : [],
			},
		};
	},
};
