// @ts-nocheck
/** Listing mapping: our input -> upstream body and query. Pure. */
import { getNearestCityByLatLng } from '../../../helpers/ip.js';
import { NEARBY_NUMERIC_FLAGS, SOA_SORT } from './enums.js';

export function getFilterByPayloadFilter(payload) {
	//todo maapping
	let filter = {
		coordinates: '',
		minBed: 0,
		maxBed: 0,
		minBath: 0,
		maxBath: 0,
		soldDateRange: 0,
		minPrice: 0,
		maxPrice: 0,
		propertyType: [],
		minHouseSize: 0,
		maxHouseSize: 0,
		minLotSize: 0,
		maxLotSize: 0,
		minYearBuild: 0,
		maxYearBuild: 0,
		minDOM: 0,
		maxDOM: 0,
		minHoa: -1,
		maxHoa: -1,
		fixerupper: 0,
		isActive: 1,
		updateNew: 0,
		propertyCriteriaLuxuryHome: 0,
		propertyCriteriaOpenHouse: 0,
		updatePriceReduced: 0,
		updateVirtualTour: 0,
		updateNewConstruction: 0,
		propertyCriteriaForeclosed: 0,
		hidePending: 0,
		photos: 0,
		sort: null,
		schoolHigh: 0,
		schoolMiddle: 0,
		schoolElementary: 0,
		schoolPre: 0,
		schoolPublic: 0,
		schoolCharter: 0,
		schoolPrivate: 0,
		schoolMinRate: 1,
		schoolIncludeUnrated: 1,
		schoolId: null,
		rentals: 0,
	};
	if (payload.minPrice !== undefined) {
		filter.minPrice = payload.minPrice;
	}
	if (payload.maxPrice !== undefined) {
		filter.maxPrice = payload.maxPrice;
	}
	if (payload.minBed !== undefined) {
		filter.minBed = payload.minBed;
	}
	if (payload.maxBed !== undefined) {
		filter.maxBed = payload.maxBed;
	}
	if (payload.minBath !== undefined) {
		filter.minBath = payload.minBath;
	}
	if (payload.maxBath !== undefined) {
		filter.maxBath = payload.maxBath;
	}
	if (payload.propertyTypes && payload.propertyTypes.length > 0) {
		filter.propertyType = payload.propertyTypes.slice();
	}
	if (payload.minSqft !== undefined) {
		filter.minHouseSize = payload.minSqft;
	}
	if (payload.maxSqft !== undefined) {
		filter.maxHouseSize = payload.maxSqft;
	}
	if (payload.minLot !== undefined) {
		filter.minLotSize = payload.minLot;
	}
	if (payload.maxLot !== undefined) {
		filter.maxLotSize = payload.maxLot;
	}
	if (payload.minYear !== undefined) {
		filter.minYearBuild = payload.minYear;
	}
	if (payload.maxYear !== undefined) {
		filter.maxYearBuild = payload.maxYear;
	}
	if (payload.minDom !== undefined) {
		filter.minDOM = payload.minDom;
	}
	if (payload.maxDom !== undefined) {
		filter.maxDOM = payload.maxDom;
	}
	if (payload.minHoa !== undefined) {
		filter.minHoa = payload.minHoa;
	}
	if (payload.maxHoa !== undefined) {
		filter.maxHoa = payload.maxHoa;
	}
	if (payload.isNewListingsOnly !== undefined) {
		filter.updateNew = payload.isNewListingsOnly;
	}
	if (payload.isReducedPrice !== undefined) {
		filter.updatePriceReduced = payload.isReducedPrice;
	}
	if (payload.isVirtualTourLinkOnly !== undefined) {
		filter.updateVirtualTour = payload.isVirtualTourLinkOnly;
	}

	if (payload.hasVideo !== undefined) {
		filter.hasVideo = payload.hasVideo;
	}

	if (payload.isNewConstruction !== undefined) {
		filter.updateNewConstruction = payload.isNewConstruction;
	}
	if (payload.isDistressed !== undefined) {
		filter.propertyCriteriaForeclosed = payload.isDistressed;
	}
	if (payload.isOpenHousesOnly !== undefined) {
		filter.propertyCriteriaOpenHouse = payload.isOpenHousesOnly;
	}
	if (payload.hasPhoto !== undefined) {
		filter.photos = payload.hasPhoto;
	}

	if (payload.sortColumn && payload.sortOrder) {
		filter.sort = 'sortby-' + payload.sortColumn + '-' + payload.sortOrder;
	}

	if (payload.searchPropertyStatus !== undefined) {
		if (payload.searchPropertyStatus === 'FOR_RENT') {
			filter.rentals = 1;
		} else if (payload.searchPropertyStatus === 'INACTIVE') {
			filter.isActive = 0;
			if (payload.soldDateRange) {
				filter.soldDateRange = payload.soldDateRange;
			}
		} else if (payload.searchPropertyStatus === 'ACTIVE') {
			filter.hidePending = 1;
		}
	}
	if (payload.schoolRequest && payload.schoolRequest.length > 0) {
		let school = payload.schoolRequest[0];
		filter.schoolId = school.schoolId;
		filter.schoolHigh = school.schoolLevel === 'HIGH' ? 1 : 0;
		filter.schoolMiddle = school.schoolLevel === 'MIDDLE' ? 1 : 0;
		filter.schoolElementary = school.schoolLevel === 'ELEMENTARY' ? 1 : 0;
		filter.schoolPre = school.schoolLevel === 'PRE_SCHOOL' ? 1 : 0;
		filter.schoolPublic = school.schoolType === 'PUBLIC' ? 1 : 0;
		filter.schoolCharter = school.schoolType === 'CHARTER' ? 1 : 0;
		filter.schoolPrivate = school.schoolType === 'PRIVATE' ? 1 : 0;
		filter.schoolMinRate = school.minRating;
		filter.schoolIncludeUnrated = school.includeUnrated ? 1 : 0;
	}
	if (payload.pageIndex !== undefined) {
		filter.pageIndex = payload.pageIndex;
	}
	if (payload.maxCountPerPage !== undefined) {
		filter.pageSize = payload.maxCountPerPage;
	}
	if (payload.maxLat && payload.minLat && payload.maxLng && payload.minLng) {
		filter.coordinates = {
			ne: {
				lat: payload.maxLat,
				lng: payload.maxLng,
			},
			sw: {
				lat: payload.minLat,
				lng: payload.minLng,
			},
		};
	}
	return filter;
}

export function getPayloadByFilter(filter = {}) {
	const payload = {};

	if (filter.minPrice !== undefined) {
		payload.minPrice = filter.minPrice;
	}
	if (filter.maxPrice !== undefined) {
		payload.maxPrice = filter.maxPrice;
	}
	if (filter.minBed !== undefined) {
		payload.minBed = filter.minBed;
	}
	if (filter.maxBed !== undefined) {
		payload.maxBed = filter.maxBed;
	}
	if (filter.minBath !== undefined) {
		payload.minBath = filter.minBath;
	}
	if (filter.maxBath !== undefined) {
		payload.maxBath = filter.maxBath;
	}
	if (Array.isArray(filter.propertyType) && filter.propertyType.length > 0) {
		payload.propertyTypes = filter.propertyType;
	}
	if (filter.minHouseSize !== undefined) {
		payload.minSqft = filter.minHouseSize;
	}
	if (filter.maxHouseSize !== undefined) {
		payload.maxSqft = filter.maxHouseSize;
	}
	if (filter.minLotSize !== undefined) {
		payload.minLot = filter.minLotSize;
	}
	if (filter.maxLotSize !== undefined) {
		payload.maxLot = filter.maxLotSize;
	}
	if (filter.minYearBuild !== undefined) {
		payload.minYear = filter.minYearBuild;
	}
	if (filter.maxYearBuild !== undefined) {
		payload.maxYear = filter.maxYearBuild;
	}
	if (filter.minDOM !== undefined) {
		payload.minDom = filter.minDOM;
	}
	if (filter.maxDOM !== undefined) {
		payload.maxDom = filter.maxDOM;
	}
	if (filter.minHoa !== undefined) {
		payload.minHoa = filter.minHoa;
	}
	if (filter.maxHoa !== undefined) {
		payload.maxHoa = filter.maxHoa;
	}

	if (filter.updateNew !== undefined) {
		payload.isNewListingsOnly = filter.updateNew;
	}
	if (filter.updatePriceReduced !== undefined) {
		payload.isReducedPrice = filter.updatePriceReduced;
	}
	if (filter.updateVirtualTour !== undefined) {
		payload.isVirtualTourLinkOnly = filter.updateVirtualTour;
	}
	if (filter.hasVideo !== undefined) {
		payload.hasVideo = filter.hasVideo;
	}
	if (filter.updateNewConstruction !== undefined) {
		payload.isNewConstruction = filter.updateNewConstruction;
	}
	if (filter.propertyCriteriaForeclosed !== undefined) {
		payload.isDistressed = filter.propertyCriteriaForeclosed;
	}
	if (filter.propertyCriteriaOpenHouse !== undefined) {
		payload.isOpenHousesOnly = filter.propertyCriteriaOpenHouse;
	}
	if (filter.photos !== undefined) {
		payload.hasPhoto = filter.photos;
	}

	if (typeof filter.sort === 'string' && filter.sort.indexOf('sortby-') === 0) {
		const sortTokens = filter.sort.split('-');
		if (sortTokens.length >= 3) {
			payload.sortColumn = sortTokens[1];
			payload.sortOrder = sortTokens.slice(2).join('-');
		}
	}

	if (filter.rentals === 1) {
		payload.searchPropertyStatus = 'FOR_RENT';
	} else if (filter.isActive === 0) {
		payload.searchPropertyStatus = 'INACTIVE';
		if (filter.soldDateRange) {
			payload.soldDateRange = filter.soldDateRange;
		}
	} else if (filter.hidePending === 1) {
		payload.searchPropertyStatus = 'ACTIVE';
	}

	if (filter.schoolId) {
		let schoolLevel = null;
		if (filter.schoolHigh === 1) {
			schoolLevel = 'HIGH';
		} else if (filter.schoolMiddle === 1) {
			schoolLevel = 'MIDDLE';
		} else if (filter.schoolElementary === 1) {
			schoolLevel = 'ELEMENTARY';
		} else if (filter.schoolPre === 1) {
			schoolLevel = 'PRE_SCHOOL';
		}

		let schoolType = null;
		if (filter.schoolPublic === 1) {
			schoolType = 'PUBLIC';
		} else if (filter.schoolCharter === 1) {
			schoolType = 'CHARTER';
		} else if (filter.schoolPrivate === 1) {
			schoolType = 'PRIVATE';
		}

		payload.schoolRequest = [
			{
				schoolId: filter.schoolId,
				schoolLevel,
				schoolType,
				minRating: filter.schoolMinRate,
				includeUnrated: filter.schoolIncludeUnrated === 1,
			},
		];
	}

	if (filter.pageIndex !== undefined) {
		payload.pageIndex = filter.pageIndex;
	}
	if (filter.pageSize !== undefined) {
		payload.maxCountPerPage = filter.pageSize;
	}
	if (
		filter.coordinates &&
		filter.coordinates.ne &&
		filter.coordinates.sw &&
		filter.coordinates.ne.lat !== undefined &&
		filter.coordinates.ne.lng !== undefined &&
		filter.coordinates.sw.lat !== undefined &&
		filter.coordinates.sw.lng !== undefined
	) {
		payload.maxLat = filter.coordinates.ne.lat;
		payload.maxLng = filter.coordinates.ne.lng;
		payload.minLat = filter.coordinates.sw.lat;
		payload.minLng = filter.coordinates.sw.lng;
	}

	return payload;
}

function getSearchInputByGeo(geo = {}) {
	if (!geo) {
		return '';
	}
	if (geo.zipcode && geo.state) {
		return `${geo.zipcode} ${geo.state}`;
	}
	if (geo.neighborhood && geo.city && geo.state) {
		return `${geo.neighborhood} ${geo.city} ${geo.state}`;
	}
	if (geo.city && geo.state) {
		return `${geo.city} ${geo.state}`;
	}
	if (geo.county && geo.state) {
		return `${geo.county} ${geo.state}`;
	}
	if (geo.state) {
		return geo.state;
	}
	return '';
}

function toSoaSort(body) {
	const [column, flip] = SOA_SORT[body.sortColumn] || [];
	if (!column) {
		delete body.sortColumn;
		delete body.sortOrder;
		return;
	}
	const asc = (body.sortOrder === 'asc') !== Boolean(flip);
	body.sortColumn = column;
	body.sortOrder = asc ? 'ASC' : 'DESC';
}

export function getSearchHousePayload(geo, filter = { pageSize: 50, pageIndex: 1 }) {
	let body = {
		input: getSearchInputByGeo(geo),
		searchType: geo?.type?.toUpperCase(),
	};
	if (filter && typeof filter === 'object') {
		Object.assign(body, filter);
		toSoaSort(body);
		// Rentals need the flag as well as the status, or the upstream returns nothing.
		if (body.searchPropertyStatus === 'FOR_RENT') {
			body.isRental = 1;
		}
		for (const key of NEARBY_NUMERIC_FLAGS) {
			if (typeof body[key] === 'boolean') {
				body[key] = body[key] ? 1 : 0;
			}
		}
		// Map search by viewport: with a geo (boundary) it is not a roam, without one it is.
		if (body.maxLat !== undefined) {
			body.isHomeRoam = !body.input;
			// nearbysearch/v2 needs an input and a type: a roam is a STATE box search in the state
			// of the viewport center (verified).
			if (!body.input) {
				const state = getNearestCityByLatLng(
					(body.maxLat + body.minLat) / 2,
					(body.maxLng + body.minLng) / 2,
					null,
				)?.state;
				if (state) {
					body.input = state;
					body.searchType = 'STATE';
				}
			}
		}
	}
	return body;
}

/** The upstream reads `location=lat,lng`; separate `lat` / `lng` params return 400. */
export function withLocation(query = {}) {
	const { lat, lng, ...rest } = query;
	if (rest.location || lat == null || lng == null) return query;
	return { ...rest, location: `${lat},${lng}` };
}
