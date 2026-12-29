/**
 * SOA-10 swap drill: what a new `server/soa/` looks like for the made-up vendor. It uses only
 * what the real folder may use: `helpers/` and `server/utils/`.
 */
import { getUtcTimeByClockText } from '../../helpers/datetime.js';
import { buildListing } from '../../helpers/listing.js';
import { withSchool } from '../../server/utils/schoolPlace.js';
import { searchTimeZoneByZipcode } from '../../server/utils/searchTimeZoneByZipcode.js';
import { HOST, KINDS, PHASES } from './vendor.js';

/* ---------- client ---------- */

async function call(path, query = {}) {
	const response = await fetch(`${HOST}${path}?${new URLSearchParams(query)}`);
	return response.ok ? response.json() : null;
}

/* ---------- ids ---------- */

/** Our geo → the vendor's area codes. */
export const areaCodes = (place) => ({
	town: `T${place.cityId || 0}`,
	post: `P${((!place.type || place.type === 'zipcode') && place.zipcode) || 0}`,
	hood: `H${place.nbhdId || 0}`,
	shire: `S${place.countyId || 0}`,
});

/* ---------- listing ---------- */

const invert = (table) => Object.fromEntries(Object.entries(table).map(([a, b]) => [b, a]));
const TYPES = invert(KINDS);
const STATUSES = invert(PHASES);

function toListing(home) {
	if (!home?.key) return null;
	const at = home.where;
	return buildListing({
		propertyId: home.key,
		timeZone: searchTimeZoneByZipcode(at?.postcode),
		address: at
			? {
					state: at.region,
					city: at.town,
					county: at.district,
					zipcode: at.postcode,
					street: at.line1,
					lat: at.y,
					lng: at.x,
				}
			: null,
		bed: home.beds,
		bath: home.baths,
		attributes: home.tags,
		price: home.usd,
		listingStatus: {
			name: STATUSES[home.phase] ?? home.phase,
			displayName: home.phaseLabel,
		},
		isRental: home.lease,
		openHouses: home.visits?.map((visit) => ({
			startDate: visit.fromDay,
			startTime: visit.opens,
			endDate: visit.toDay,
			endTime: visit.closes,
		})),
		priceChange: home.usdDelta,
		grage: home.parking,
		mlsNumber: home.boardRef,
		mlsId: home.board.code,
		mlsName: home.board.title,
		sqftTotal: home.floorFt,
		lotSizeSqft: home.landFt,
		yearBuilt: home.built,
		photos: home.pictures.length ? home.pictures.map((picture) => picture.src) : null,
		photoCount: home.pictureTotal,
		closeDate: getUtcTimeByClockText(home.ends.closed),
		soldDate: getUtcTimeByClockText(home.ends.sold),
		createDate: getUtcTimeByClockText(home.starts.made),
		listDate: getUtcTimeByClockText(home.starts.listed),
		onMarketDate: getUtcTimeByClockText(home.starts.live),
		listingType: TYPES[home.kind] ?? home.kind,
		officeListName: home.agency,
		officeListPhone: home.agencyPhone,
		agentListFullName: home.agent,
		agentLicenses: home.agentIds,
		daysOnMarket: home.age,
		listingUrl: home.slug,
		description: home.blurb,
		groupedFeatures: home.extras,
	});
}

const toListings = (homes) => (homes ?? []).map(toListing).filter(Boolean);

export const listing = {
	async searchListingsByGeo(geo, filter = null) {
		if (geo?.type === 'school' && geo.schoolId && !withSchool(geo)) {
			return { listings: [], totalCount: 0 };
		}
		const found = await call('/v9/homes/find', {
			area: geo?.path ?? '',
			want: JSON.stringify(filter ?? {}),
		});
		if (!found) return null;
		return {
			listings: toListings(found.hits),
			totalCount: found.hits.length ? (found.all ?? 0) : 0,
		};
	},
	async searchListingById(propertyId) {
		return toListing(await call(`/v9/homes/${propertyId}`));
	},
	async searchHistoryById(propertyId) {
		const found = await call(`/v9/homes/${propertyId}/events`);
		if (!found) return null;
		return found.events.map((event) => ({
			date: getUtcTimeByClockText(String(event.when || '').trim()),
			kind: String(event.what || '').trim(),
			...(event.usd != null && event.usd !== '' && { price: event.usd }),
			note: (event.memo || '').trim(),
		}));
	},
	async searchNearbyByPoint({ lat, lng, size }) {
		return toListings((await call('/v9/around/sale', { y: lat, x: lng, n: size }))?.hits);
	},
	async searchNearbySoldByPoint({ lat, lng, size }) {
		return toListings((await call('/v9/around/gone', { y: lat, x: lng, n: size }))?.hits);
	},
};

/* ---------- market ---------- */

export const market = {
	async searchMarketByGeo(place) {
		const found = await call('/v9/stats', areaCodes(place));
		if (!found) return null;
		const months = Object.fromEntries(
			found.areas.map((area) => [
				area.level,
				area.months.map((month) => ({
					month: month.ym.replace('-', '/'),
					listPrice: month.mid,
					daysOnMarket: month.days,
					pricePerSqft: month.sqft,
					inventory: month.stock,
				})),
			]),
		);
		return { neighborhood: null, zipcode: null, city: null, county: null, ...months };
	},
};
