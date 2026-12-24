/**
 * User SOA. Contract: docs/api/user.md, not verified on a live server, so answers are read
 * loosely and anything unexpected is `unavailable`.
 */
import { fail, ok, type ErrorCode, type Result } from '../../../helpers/types/result.js';
import type {
	CodeChannel,
	Favorite,
	NewUser,
	Profile,
	ProfileChanges,
	SavedSearch,
	SessionUser,
} from '../../../helpers/types/user.js';
import { logStep } from '../../utils/requestLog.js';
import { callUserService, type CallOptions } from './call.js';
import { FAVORITE_TYPE, NEW_USER_ROLE } from './enums.js';
import {
	toFavorite,
	toProfile,
	toRows,
	toSavedSearch,
	toSessionUser,
	toSoaSavedSearch,
} from './map.js';

const all = (status: ErrorCode, codes = [400, 401, 403, 404]) =>
	Object.fromEntries(codes.map((code) => [code, status]));
const id = encodeURIComponent;

async function send(
	method: 'POST' | 'PUT' | 'DELETE',
	path: string,
	options?: CallOptions,
): Promise<Result<void>> {
	const result = await callUserService(method, path, options);
	return result.ok ? ok(undefined) : result;
}

/** For "forgot" and "send code": an unknown email answers like a known one. */
async function sendQuietly(method: 'POST' | 'PUT', path: string, body: object) {
	const result = await send(method, path, { body, statuses: all('not_found') });
	return !result.ok && result.error.code === 'not_found' ? ok(undefined) : result;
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

export async function searchUserByPassword(
	email: string,
	password: string,
): Promise<Result<SessionUser>> {
	const result = await callUserService('POST', '/authentication', {
		body: { name: email, email, password },
		statuses: all('wrong_login'),
	});
	if (!result.ok) return result;
	const raw = result.data;
	if (raw?.authenticated === false && raw.googleConnected) return fail('use_google');
	const user = readUser(raw, 'wrong_login', email);
	const inactive = (raw?.baseUserInfo ?? raw)?.activated === false;
	return user.ok && inactive ? fail('not_allowed') : user;
}

/**
 * The answer of the sign-up is no proof of who asks (it may name an account that was already
 * there), so the typed password signs in.
 */
export async function addUser(user: NewUser): Promise<Result<SessionUser>> {
	const result = await callUserService('POST', '/users', {
		body: { ...user, role: NEW_USER_ROLE },
		statuses: { 409: 'already_exists', 400: 'invalid_input' },
	});
	return result.ok ? searchUserByPassword(user.email, user.password) : result;
}

export const sendPasswordReset = (email: string) =>
	sendQuietly('PUT', '/email/reset-password', { email });

export const setPasswordByToken = (token: string, password: string) =>
	send('PUT', `/tokens/${id(token)}/password`, {
		body: { password },
		statuses: all('code_expired', [400, 401, 403, 404, 410]),
	});

/** Missing: a known upstream call that changes a password with the old one. */
export async function changePassword(
	userId: string,
	oldPassword: string,
	password: string,
): Promise<Result<void>> {
	return fail('unavailable');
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

async function searchRows<T>(path: string, read: (row: any) => T | null): Promise<Result<T[]>> {
	const result = await callUserService('GET', path);
	if (!result.ok) return result;
	const rows = toRows(result.data);
	return rows ? ok(rows.map(read).filter(Boolean) as T[]) : fail('unavailable');
}

export const searchFavoritesById = (userId: string): Promise<Result<Favorite[]>> =>
	searchRows(`/users/${id(userId)}/favorite/properties`, toFavorite);

export const addFavorite = (userId: string, propertyId: string) =>
	send('POST', `/users/${id(userId)}/favorites`, {
		body: { userId, propertyId, type: FAVORITE_TYPE },
	});

export const removeFavorite = (userId: string, propertyId: string) =>
	send('PUT', `/users/${id(userId)}/favorites`, {
		body: { userId, propertyId, enabled: false },
	});

export const searchSavedSearchesById = (userId: string): Promise<Result<SavedSearch[]>> =>
	searchRows(`/users/${id(userId)}/saved-searches`, toSavedSearch);

/** `url`: a search link of ours. */
export async function addSavedSearch(
	userId: string,
	name: string,
	url: string,
): Promise<Result<{ searchId: string | null }>> {
	const result = await callUserService('POST', `/users/${id(userId)}/saved-searches`, {
		body: toSoaSavedSearch(userId, name, url),
		statuses: { 409: 'already_exists' },
	});
	if (!result.ok) return result;
	return ok({ searchId: toSavedSearch(result.data)?.searchId ?? null });
}

export const removeSavedSearch = (userId: string, searchId: string) =>
	send('DELETE', `/users/${id(userId)}/saved-searches/${id(searchId)}`);
