/**
 * `authentication()`: signed in, else `login_required`. `authentication(['userId', …])`: the
 * handler also gets those session values, and only those, as `req.auth` (read only: writes go
 * through `session.ts`).
 */
import type { Request, RequestHandler } from 'express';
import { sessionFavoriteIds, sessionUserId } from './session.js';
import { sendResult } from '../utils/sendResult.js';
import { fail } from '../../helpers/types/result.js';
import type { SessionUser } from '../../helpers/types/user.js';

type AuthValues = {
	userId: string;
	firstName: string | undefined;
	email: string | undefined;
	favoriteIds: string[] | undefined;
};
export type AuthKey = keyof AuthValues;
export type AuthRequest<K extends AuthKey = never> = Request & { auth: Pick<AuthValues, K> };

type SessionRequest = Request & { session?: { user?: SessionUser } };

/** Where each value is stored in the session. */
const READ: { [K in AuthKey]: (req: SessionRequest) => AuthValues[K] } = {
	userId: (req) => sessionUserId(req)!,
	firstName: (req) => req.session?.user?.firstName,
	email: (req) => req.session?.user?.email,
	favoriteIds: (req) => sessionFavoriteIds(req) ?? undefined,
};

export function authentication(keys: AuthKey[] = []): RequestHandler {
	return (req, res, next) => {
		if (!sessionUserId(req)) {
			sendResult(res, fail('login_required'));
			return;
		}
		(req as AuthRequest<AuthKey>).auth = Object.fromEntries(
			keys.map((key) => [key, READ[key](req)]),
		) as AuthValues;
		next();
	};
}
