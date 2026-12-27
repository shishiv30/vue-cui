/** Words only the user service uses. */
export const NEW_USER_ROLE = 'NORMAL';
/** A record a lead form made: it cannot sign in, and sign-up upgrades it. */
export const LEAD_ROLE = 'LEAD';
/** `passwordStatus` of a password the user chose. */
export const PASSWORD_SET = 'USER_SET';
export const FAVORITE_TYPE = 'ADD_RED_HEART';
/** As many favorites as the session keeps for the hearts. */
export const FAVORITE_LIMIT = 500;
export const SAVED_SEARCH_PAGE = { page: 1, size: 50, sort: 'UPDATE_TIME' };
/** `SavedSearchCriteria` fields our filter can fill; the integer ones are rounded. */
export const CRITERIA_INTEGERS = [
	'minBed',
	'maxBed',
	'minPrice',
	'maxPrice',
	'minLot',
	'maxLot',
	'minYear',
	'maxYear',
	'minHoa',
	'maxHoa',
];
export const CRITERIA_NUMBERS = [
	'minBath',
	'maxBath',
	'minSqft',
	'maxSqft',
	'minLat',
	'maxLat',
	'minLng',
	'maxLng',
];
export const CRITERIA_FLAGS = ['hasPhoto', 'isNewConstruction', 'isOpenHousesOnly'];
/** A saved search of sold homes is told apart by its name. */
export const SOLD_PREFIX = 'Sold: ';
