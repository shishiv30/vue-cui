/**
 * SOA-10 swap drill: a made-up vendor. It answers with other paths, field names and enums than
 * our upstream. The data is the recorded fixtures, rewritten into this vendor's shape.
 */
export const HOST = 'http://vendor.test';

export const KINDS = {
	SINGLE_FAMILY_HOUSE: 'dwelling.detached',
	CONDO: 'dwelling.flat',
	MULTI_FAMILY: 'dwelling.multi',
	MOBILE: 'dwelling.mobile',
	LAND: 'plot',
	COMMERCIAL: 'business',
};
export const PHASES = { ACTIVE: 'live', PENDING: 'held', SOLD: 'gone', FOR_RENT: 'lease' };
export const AREA_LEVELS = {
	neighborhood: 'dailyNeighborhoodStatisticsList',
	zipcode: 'dailyZipcodeStatisticsList',
	city: 'dailyCityStatisticsList',
	county: 'dailyCountyStatisticsList',
};

const price = (row) => {
	const status = row.listingStatus?.name;
	if (status === 'SOLD') return row.soldPrice || row.closePrice;
	if (status !== 'ACTIVE' && status !== 'PENDING') {
		return row.closePrice || row.soldPrice || row.listPrice;
	}
	return row.listPrice;
};

function toHome(row) {
	if (!row) return row;
	const at = row.address || {};
	return {
		key: row.mlsPublicRecordAssociation?.id,
		kind: KINDS[row.listingType?.name] ?? row.listingType?.name,
		phase: PHASES[row.listingStatus?.name] ?? row.listingStatus?.name,
		phaseLabel: row.listingStatus?.displayName,
		lease: row.listingStatus?.name === 'FOR_RENT' || !!row.rentalDetails,
		where: row.address && {
			region: at.state ?? at.stateCode,
			town: at.city,
			district: at.county,
			postcode: at.zipCode ?? at.zipcode,
			line1: at.addressInfo ?? at.street ?? at.addressLine1,
			y: at.latitude,
			x: at.longitude,
		},
		beds: row.bedrooms,
		baths: row.bathroomsTotal,
		tags: row.attributesTags,
		usd: price(row),
		usdDelta: row.priceChangeAmount,
		parking: row.parkingGarageSpace,
		board: { code: row.mls?.id, title: row.mls?.name },
		boardRef: row.mlsNumber,
		floorFt: row.sqftTotal,
		landFt: row.lotSizeSqft,
		built: row.yearBuilt,
		pictures: (row.photos || []).map((photo) => ({
			src: (typeof photo === 'string' ? photo : photo.url).replace(
				/(?:_r|_l|_p)?\.webp$/i,
				'_p.webp',
			),
		})),
		pictureTotal: row.photoCount,
		ends: { closed: row.closeDate, sold: row.soldDate },
		starts: { made: row.createdAt, listed: row.listDate, live: row.onMarketDateTime },
		visits: row.currentOpenHouses?.map((visit) => ({
			fromDay: visit.startDate,
			opens: visit.startTime,
			toDay: visit.endDate,
			closes: visit.endTime,
		})),
		agency: row.officeListName,
		agencyPhone: row.officeListPhone,
		agent: row.agentListFullName,
		agentIds: row.agentLicenses,
		age: row.daysOnMarket,
		slug: row.listingUrl,
		blurb: row.publicRemarks,
		extras: row.groupedFeatures,
	};
}

function toEvents(raw) {
	const data = raw?.data ?? raw;
	const rows = Array.isArray(data)
		? data
		: data?.histories || data?.list || data?.items || data?.records || [];
	return {
		events: rows.map((row) => ({
			when: row.eventDate || row.transactionDate || row.date || row.closeDate || row.recordedDate,
			what: row.eventType || row.type || row.status || row.event,
			usd: row.price,
			memo: [row.description, row.remarks].find((value) => typeof value === 'string'),
		})),
	};
}

const toStats = (raw) => ({
	areas: Object.entries(AREA_LEVELS)
		.filter(([, list]) => Array.isArray(raw[list]))
		.map(([level, list]) => ({
			level,
			months: raw[list].map((stat) => ({
				ym: String(stat.monthYear).replace('/', '-'),
				mid: stat.allTypeMedianListPrice,
				days: stat.allTypeMedianDom,
				sqft: stat.allTypeMedianPricePerSqftHouse,
				stock: stat.allTypeTotalInventory,
			})),
		})),
});

/** Our recorded call that holds the data a vendor path asks for. */
const RECORDED = [
	[
		/^\/v9\/homes\/find$/,
		(call) => call.path.startsWith('/listings/') && !call.query.location,
		(raw) => ({ hits: raw.listings.map(toHome), all: raw.articleTotalCount ?? raw.totalCount }),
	],
	[/^\/v9\/homes\/[^/]+$/, (call) => call.path.endsWith('/primary-listing'), toHome],
	[/^\/v9\/homes\/[^/]+\/events$/, (call) => call.path.endsWith('/histories'), toEvents],
	[
		/^\/v9\/around\/sale$/,
		(call) => call.path === '/listings/nearbysearch/v2' && call.query.location,
		(raw) => ({ hits: raw.listings.map(toHome) }),
	],
	[
		/^\/v9\/around\/gone$/,
		(call) => call.path === '/listings/nearbysoldsearch',
		(raw) => ({ hits: raw.map(toHome) }),
	],
	[/^\/v9\/stats$/, (call) => call.service === 'market', toStats],
];

/** `fetch` for the vendor: `calls` of one fixture. Every asked URL is kept in `asked`. */
export function vendorFetch(calls, asked) {
	return async (url) => {
		const { origin, pathname, searchParams } = new URL(String(url));
		const route = origin === HOST && RECORDED.find(([path]) => path.test(pathname));
		const call = route && calls.find(route[1]);
		if (!call) throw new Error(`vendor has nothing for ${url}`);
		asked.push({ path: pathname, query: Object.fromEntries(searchParams), recorded: call });
		if (call.status && call.status !== 200) return new Response('', { status: call.status });
		return new Response(JSON.stringify(route[2](call.response)));
	};
}
