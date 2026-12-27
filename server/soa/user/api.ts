/**
 * User SOA. Contract: docs/api/user.md (matches the API definition, never run), so answers are
 * read loosely and anything unexpected is `unavailable`.
 */
import { fail, ok, type ErrorCode, type Result } from '../../../helpers/types/result.js';
import type {
	CodeChannel,
	Favorite,
	PendingActivation,
	Profile,
	ProfileChanges,
	SavedSearch,
	SessionUser,
} from '../../../helpers/types/user.js';
import { logStep } from '../../utils/requestLog.js';
import { searchListingById } from '../listing/api.js';
import { callUserService, type CallOptions } from './call.js';
import { FAVORITE_LIMIT, FAVORITE_TYPE, NEW_USER_ROLE, SAVED_SEARCH_PAGE } from './enums.js';
import {
	getAccountByUser,
	NO_ACCOUNT,
	toFavorites,
	toProfile,
	toRows,
	toSavedSearch,
	toSessionUser,
	toSoaSavedSearch,
	type Account,
} from './map.js';

const all = (status: ErrorCode, codes = [400, 401, 403, 404]) =>
	Object.fromEntries(codes.map((code) => [code, status]));
const id = encodeURIComponent;

const isRefused = (data: any) => data?.result === false || data?.sent === false;

/** `{ result: false }` or `{ sent: false }` is a failure, whatever the status. */
async function send(
	method: 'POST' | 'PUT' | 'DELETE',
	path: string,
	options?: CallOptions,
	refused: ErrorCode = 'unavailable',
): Promise<Result<void>> {
	const result = await callUserService(method, path, options);
	if (!result.ok) return result;
	return isRefused(result.data) ? fail(refused) : ok(undefined);
}

/**
 * For "send me an email or a code": an unknown user answers like a known one, so neither a
 * refusing status nor `false` may show.
 */
async function sendQuietly(method: 'POST' | 'PUT', path: string, body: object) {
	// 422: no verified phone to text.
	const statuses = all('not_found', [400, 401, 403, 404, 422]);
	const result = await callUserService(method, path, { body, statuses });
	if (!result.ok) return result.error.code === 'not_found' ? ok(undefined) : result;
	// The step name only: no value of the answer is logged.
	if (isRefused(result.data)) logStep('soa.user.send.refused');
	return ok(undefined);
}

/** Fails closed: only `authenticated: true` signs anyone in. */
function readUser(raw: any, refused: ErrorCode, email?: string): Result<SessionUser> {
	if (raw?.authenticated === false) return fail(refused);
	if (raw?.authenticated !== true) {
		// The step name only: no value of the answer is logged.
		logStep('soa.user.signIn.missingField.authenticated');
		return fail('unavailable');
	}
	const user = toSessionUser(raw, email);
	return user ? ok(user) : fail('unavailable');
}

export const sendActivation = (userId: string) =>
	sendQuietly('PUT', '/email/activation', { id: userId });

/** Not activated: the id from the answer, for the activation email only. */
function toPending(view: any): Result<PendingActivation> | null {
	return view?.activated === false && view.id ? ok({ activationId: String(view.id) }) : null;
}

export async function searchUserByPassword(
	email: string,
	password: string,
): Promise<Result<SessionUser | PendingActivation>> {
	const result = await callUserService('POST', '/authentication', {
		body: { email, password },
		statuses: all('wrong_login'),
	});
	if (!result.ok) return result;
	const raw = result.data;
	if (raw?.authenticated === false && raw.baseUserInfo?.googleConnected) {
		return fail('use_google');
	}
	const user = readUser(raw, 'wrong_login', email);
	// Only a right password tells that the account waits for activation.
	return (user.ok && toPending(raw.baseUserInfo)) || user;
}

export async function searchAccountByEmail(email: string): Promise<Result<Account>> {
	const result = await callUserService('GET', `/users/email/${id(email)}/info`);
	// Only "not found" means there is no account.
	if (!result.ok) return result.error.code === 'not_found' ? ok(NO_ACCOUNT) : result;
	const account = getAccountByUser(result.data);
	return account ? ok(account) : fail('unavailable');
}

/**
 * Sign-up by email only: the service sends the activation mail itself. Answers the new id,
 * which is no proof of who asks.
 */
export async function addUser(email: string): Promise<Result<string>> {
	const result = await callUserService('POST', '/users', {
		body: {
			email,
			userByEmail: true,
			needPasswordEmail: true,
			lastName: '',
			role: NEW_USER_ROLE,
		},
		statuses: all('already_exists', [400, 409]),
	});
	if (!result.ok) return result;
	const userId = result.data?.id;
	return userId ? ok(String(userId)) : fail('unavailable');
}

export const sendPasswordReset = (email: string) =>
	sendQuietly('PUT', '/email/reset-password', { email });

/** The signed-in user's own address: nothing to hide, so a refusal shows. */
export const sendOwnPasswordReset = (email: string) =>
	send('PUT', '/email/reset-password', { body: { email } });

export const setPasswordByToken = (token: string, password: string) =>
	send(
		'PUT',
		`/tokens/${id(token)}/password`,
		{ body: { password }, statuses: all('code_expired', [400, 401, 403, 404, 410]) },
		'code_expired',
	);

/** Activates and sets the password in one call; the token is then gone. Answers the user id. */
export async function activateByToken(token: string, password: string): Promise<Result<string>> {
	const result = await callUserService('PUT', `/tokens/${id(token)}/activation`, {
		body: { password },
		statuses: all('code_expired', [400, 401, 403, 404, 409, 410]),
	});
	if (!result.ok) return result;
	const { isActivated, userId } = result.data ?? {};
	if (isActivated === false) return fail('code_expired');
	return isActivated === true && userId ? ok(String(userId)) : fail('unavailable');
}

export const sendCode = (
	channel: CodeChannel,
	email: string,
	links: { returnUri: string; redirectUri: string },
) =>
	channel === 'email'
		? sendQuietly('POST', '/email/otp', { email, ...links })
		: sendQuietly('POST', '/phone/otp', { email, redirectUri: links.redirectUri });

export async function searchUserByCode(
	channel: CodeChannel,
	email: string,
	code: string,
): Promise<Result<SessionUser>> {
	const path = channel === 'email' ? '/email/otp/verify' : '/phone/otp/verify';
	const result = await callUserService('POST', path, {
		body: { email, code },
		statuses: { ...all('code_wrong'), 410: 'code_expired' },
	});
	return result.ok ? readUser(result.data, 'code_wrong', email) : result;
}

export async function searchUserByLink(token: string): Promise<Result<SessionUser>> {
	const result = await callUserService('POST', '/email/otp/token/verify', {
		body: { token },
		statuses: all('code_expired', [400, 401, 403, 404, 410]),
	});
	return result.ok ? readUser(result.data, 'code_expired') : result;
}

export async function searchProfileById(userId: string): Promise<Result<Profile>> {
	const result = await callUserService('GET', `/users/${id(userId)}/info`);
	if (!result.ok) return result;
	const profile = toProfile(result.data);
	return profile ? ok(profile) : fail('unavailable');
}

/** The current values go along with the changes, in case the upstream replaces the record. */
export async function saveProfile(
	userId: string,
	changes: ProfileChanges,
): Promise<Result<Profile>> {
	const current = await searchProfileById(userId);
	if (!current.ok) return current;
	const profile = { ...current.data, ...changes };
	const body = Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== null));
	const result = await send('PUT', `/users/${id(userId)}`, {
		body,
		statuses: { 400: 'invalid_input', 409: 'already_exists' },
	});
	return result.ok ? ok(profile) : result;
}

/** Texts a code to the new number; nothing is saved yet. */
export const sendPhoneCode = (userId: string, phone: string) =>
	send('POST', `/users/${id(userId)}/phone`, {
		body: { phone },
		statuses: { 400: 'invalid_input' },
	});

/** Saves the number the code went to, and answers the profile as it is then. */
export async function savePhoneByCode(userId: string, code: string): Promise<Result<Profile>> {
	const result = await callUserService('POST', `/users/${id(userId)}/phone/verify`, {
		body: { code },
		statuses: all('code_wrong', [400, 422]),
	});
	if (!result.ok) return result;
	if (result.data?.result === false) return fail('code_wrong');
	return result.data?.result === true ? searchProfileById(userId) : fail('unavailable');
}

const LISTINGS = 24;
const AT_ONCE = 4;

/** Every id, with the listing for the first ones; a listing that cannot be loaded stays null. */
export async function searchFavoritesById(userId: string): Promise<Result<Favorite[]>> {
	const result = await callUserService('GET', `/users/${id(userId)}/favorite/properties`, {
		query: { pageLimit: FAVORITE_LIMIT },
	});
	if (!result.ok) return result;
	const favorites = toFavorites(result.data);
	if (!favorites) return fail('unavailable');
	const shown = favorites.slice(0, LISTINGS);
	for (let start = 0; start < shown.length; start += AT_ONCE) {
		await Promise.all(
			shown.slice(start, start + AT_ONCE).map(async (item) => {
				item.listing = await searchListingById(item.propertyId).catch(() => null);
			}),
		);
	}
	return ok(favorites);
}

export const addFavorite = (userId: string, propertyId: string) =>
	send('POST', `/users/${id(userId)}/favorites`, {
		body: { propertyId, type: FAVORITE_TYPE },
	});

export const removeFavorite = (userId: string, propertyId: string) =>
	send('PUT', `/users/${id(userId)}/favorites`, {
		body: { propertyId, enabled: false },
	});

export async function searchSavedSearchesById(userId: string): Promise<Result<SavedSearch[]>> {
	const result = await callUserService('GET', `/users/${id(userId)}/saved-searches`, {
		query: SAVED_SEARCH_PAGE,
	});
	if (!result.ok) return result;
	const rows = toRows(result.data);
	return rows ? ok(rows.map(toSavedSearch).filter(Boolean) as SavedSearch[]) : fail('unavailable');
}

/** `url`: a search link of ours. */
export async function addSavedSearch(
	userId: string,
	name: string,
	url: string,
): Promise<Result<{ searchId: string | null }>> {
	const result = await callUserService('POST', `/users/${id(userId)}/saved-searches`, {
		body: toSoaSavedSearch(name, url),
		statuses: { 409: 'already_exists' },
	});
	if (!result.ok) return result;
	const searchId = toSavedSearch(result.data)?.searchId;
	const plain = typeof result.data === 'string' ? result.data : null;
	return ok({ searchId: searchId ?? plain });
}

export const removeSavedSearch = (userId: string, searchId: string) =>
	send('DELETE', `/users/${id(userId)}/saved-searches/${id(searchId)}`);
