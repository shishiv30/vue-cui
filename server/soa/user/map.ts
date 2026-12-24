/** User mapping, both ways. Pure; a missing field is `null`, never a crash. */
import { searchFilter } from '../../../helpers/filter.js';
import { parseLink, getSearchUrlByLink } from '../../../helpers/searchLink.js';
import type { Favorite, Profile, SavedSearch, SessionUser } from '../../../helpers/types/user.js';
import { getSearchHousePayload, toListing, toSoaFilter } from '../listing/map.js';
import { SOLD_PREFIX } from './enums.js';

const text = (value: unknown) =>
	typeof value === 'string' || typeof value === 'number' ? String(value) || null : null;

/** A list answer: the list itself or one in a wrapper. Anything else → null. */
export function toRows(raw: any): any[] | null {
	if (raw == null) return [];
	const rows = [
		raw,
		raw.data,
		raw.content,
		raw.items,
		raw.list,
		raw.favorites,
		raw.savedSearches,
	].filter(Array.isArray);
	return rows[0] ?? null;
}

/** A user view or a login answer. Without an id there is no user. */
export function toSessionUser(raw: any, email = ''): SessionUser | null {
	const view = raw?.baseUserInfo ?? raw?.user ?? raw;
	const id = text(view?.userId ?? view?.id);
	return id
		? { id, firstName: text(view.firstName) ?? '', email: text(view.email) ?? email }
		: null;
}

export function toProfile(raw: any): Profile | null {
	const view = raw?.user ?? raw;
	if (!view || typeof view !== 'object') return null;
	return {
		firstName: text(view.firstName),
		lastName: text(view.lastName),
		email: text(view.email),
		phone: text(view.phone),
	};
}

/** A row may be a listing, or hold one. A listing that cannot be read leaves the id. */
export function toFavorite(row: any): Favorite | null {
	const raw = row?.listing ?? row?.property ?? row;
	let listing = null;
	try {
		listing = raw?.listingStatus ? toListing(raw) : null;
	} catch {
		// not the listing shape we know
	}
	const propertyId =
		listing?.propertyId ?? text(row?.propertyId ?? raw?.mlsPublicRecordAssociation?.id);
	return propertyId ? { propertyId, listing } : null;
}

export function toSavedSearch(row: any): SavedSearch | null {
	const searchId = text(row?.searchId ?? row?.savedSearchId ?? row?.id);
	if (!searchId) return null;
	return {
		searchId,
		name: text(row.searchName ?? row.name),
		url: getSearchUrlByLink(row.url),
	};
}

/** `url`: a search link of ours (`getSearchUrlByLink`). The criteria: page 1, no sort. */
export function toSoaSavedSearch(userId: string, name: string, url: string) {
	const { geo, filter, box } = parseLink(url)!;
	const { sort, order, size, index, ...wanted } = searchFilter(filter);
	const criteria = getSearchHousePayload(geo, {
		...toSoaFilter({ ...wanted, ...(box && { box }) }),
		pageSize: 50,
		pageIndex: 1,
	});
	const sold = wanted.propertyStatus === 'sold';
	return {
		userId,
		searchName: sold ? `${SOLD_PREFIX}${name}` : name,
		savedSearchCriteria: criteria,
		url,
		checkDuplicate: true,
	};
}
