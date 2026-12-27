/** User mapping, both ways. Pure; a missing field is `null`, never a crash. */
import { searchFilter } from '../../../helpers/filter.js';
import { parseLink, getSearchUrlByLink } from '../../../helpers/searchLink.js';
import type {
	EmailCheck,
	Favorite,
	Profile,
	SavedSearch,
	SessionUser,
} from '../../../helpers/types/user.js';
import { getSearchHousePayload, toSoaFilter } from '../listing/map.js';
import {
	CRITERIA_FLAGS,
	CRITERIA_INTEGERS,
	CRITERIA_NUMBERS,
	LEAD_ROLE,
	PASSWORD_SET,
	SOLD_PREFIX,
} from './enums.js';

const text = (value: unknown) =>
	typeof value === 'string' || typeof value === 'number' ? String(value) || null : null;

/** A list answer: the list itself, or the list it holds (beside a count). Else null. */
export function toRows(raw: any): any[] | null {
	if (raw == null) return [];
	if (Array.isArray(raw)) return raw;
	return typeof raw === 'object' ? (Object.values(raw).find(Array.isArray) ?? null) : null;
}

/** A user view or a login answer. Without an id there is no user. */
export function toSessionUser(raw: any, email = ''): SessionUser | null {
	const view = raw?.baseUserInfo ?? raw?.user ?? raw;
	const id = text(view?.userId ?? view?.id);
	return id
		? { id, firstName: text(view.firstName) ?? '', email: text(view.email) ?? email }
		: null;
}

/** `pendingId`: an account that can only be activated; for the server session, never the browser. */
export type Account = { check: EmailCheck; pendingId: string | null };

export const NO_ACCOUNT: Account = {
	check: {
		exists: false,
		hasPassword: false,
		emailVerified: false,
		phoneVerified: false,
		phoneLast4: null,
	},
	pendingId: null,
};

/** A user view by email -> the ways it can sign in. `null`: no id, so not a user. */
export function getAccountByUser(raw: any): Account | null {
	const view = raw?.user ?? raw;
	const id = text(view?.id ?? view?.userId);
	if (!id) return null;
	if (view.role === LEAD_ROLE) return NO_ACCOUNT;
	const hasPassword = view.passwordStatus === PASSWORD_SET;
	const emailVerified = view.activated === true;
	const phoneVerified = !!view.phoneVerifiedAt;
	const digits = (text(view.phone) ?? '').replace(/\D/g, '');
	const phoneLast4 = phoneVerified && digits.length >= 4 ? digits.slice(-4) : null;
	return {
		check: { exists: true, hasPassword, emailVerified, phoneVerified, phoneLast4 },
		pendingId: hasPassword || emailVerified || phoneVerified ? null : id,
	};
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

/** `{ favorites: [{ propertyId, … }] }` -> ids; the listings are loaded apart. */
export function toFavorites(raw: any): Favorite[] | null {
	if (!Array.isArray(raw?.favorites)) return null;
	return raw.favorites
		.map((row: any) => ({ propertyId: text(row?.propertyId), listing: null }))
		.filter((item: any) => item.propertyId);
}

export function toSavedSearch(row: any): SavedSearch | null {
	const searchId = text(row?.searchID ?? row?.searchId ?? row?.savedSearchId ?? row?.id);
	if (!searchId) return null;
	return {
		searchId,
		name: text(row.searchName ?? row.name),
		url: getSearchUrlByLink(row.url),
	};
}

function toGeoCriteria(geo: any, hasBox: boolean) {
	if (geo?.type === 'school') return { input: geo.schoolId, searchType: 'SCHOOL' };
	const { input, searchType } = getSearchHousePayload(geo);
	if (input) {
		const street = geo?.type === 'address' && geo.address ? `${geo.address} ` : '';
		return { input: `${street}${input}`, searchType };
	}
	return hasBox ? { searchType: 'RECTANGLE', isHomeRoam: true } : {};
}

/** Our filter and place in `SavedSearchCriteria`. What it has no field for stays in our url. */
export function toSoaCriteria(url: string) {
	const { geo, filter, box } = parseLink(url)!;
	const { sort, order, size, index, ...wanted } = searchFilter(filter);
	const source: Record<string, any> = toSoaFilter({ ...wanted, ...(box && { box }) });
	const criteria: Record<string, unknown> = toGeoCriteria(geo, !!box);
	for (const name of CRITERIA_INTEGERS) {
		if (Number.isFinite(source[name])) criteria[name] = Math.round(source[name]);
	}
	for (const name of CRITERIA_NUMBERS) {
		if (Number.isFinite(source[name])) criteria[name] = source[name];
	}
	for (const name of CRITERIA_FLAGS) {
		if (source[name]) criteria[name] = 1;
	}
	if (source.propertyTypes) criteria.propertyTypes = source.propertyTypes;
	if (source.searchPropertyStatus) criteria.searchPropertyStatus = source.searchPropertyStatus;
	if (source.searchPropertyStatus === 'FOR_RENT') criteria.isRental = 1;
	return { ...criteria, pageIndex: 1, maxCountPerPage: 50 };
}

/** `url`: a search link of ours (`getSearchUrlByLink`). */
export function toSoaSavedSearch(name: string, url: string) {
	const sold = parseLink(url)!.filter.propertyStatus === 'sold';
	return {
		searchName: sold ? `${SOLD_PREFIX}${name}` : name,
		savedSearchCriteria: toSoaCriteria(url),
		url,
		checkDuplicate: true,
	};
}
