// @ts-nocheck
import session from 'express-session';
import createMemoryStore from 'memorystore';
import crypto from 'crypto';
import config from '../config.js';
import { DAY_MS, HOUR_MS } from '../../helpers/time.js';

/** Memory store cap; oldest sessions drop first. */
const MAX_SESSIONS = 10000;

/**
 * Crawlers and scripts: no session, so they cannot push real users out of the store. Not
 * `express-useragent`: its list also matches in-app browsers (Pinterest, WhatsApp).
 */
const BOT_AGENT =
	/(?<!cu)bot|crawl|spider|slurp|facebookexternalhit|mediapartners|google-inspectiontool|googleother|embedly|pingdom|lighthouse|monitoring|curl|wget|python|go-http-client|okhttp|postman/i;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export function isBot(req) {
	const agent = req.headers['user-agent'];
	return !agent || BOT_AGENT.test(agent);
}

/** What the browser may know of the signed-in user (set at login), else `null`. */
export function sessionUser(req): { firstName: string } | null {
	const user = req.session?.user;
	return user ? { firstName: String(user.firstName || '') } : null;
}

/** The signed-in user's id, for upstream calls only: never from the client, never sent to it. */
export function sessionUserId(req): string | null {
	const id = req.session?.user?.id;
	return id ? String(id) : null;
}

/** Above this the ids are not kept, so no page paints from half a list. */
const MAX_FAVORITES = 500;

/** The favorite home ids of the last list, changed by add and remove; `null`: not read yet. */
export function sessionFavoriteIds(req): string[] | null {
	return req.session?.favoriteIds ?? null;
}

export function keepFavoriteIds(req, ids: string[]) {
	if (!req.session) return;
	req.session.favoriteIds = ids.length > MAX_FAVORITES ? undefined : ids;
}

/**
 * New session id (call at login). Keeps what belongs to the visit. Resolves with the old id, for
 * stores keyed by it. Rejects without a session (bots).
 */
export function regenerateSession(req): Promise<string> {
	return new Promise((resolve, reject) => {
		if (!req.session) {
			reject(new Error('No session to regenerate'));
			return;
		}
		const oldId = req.sessionID;
		const { landingPage, landingUrl, anonymousId } = req.session;
		req.session.regenerate((error) => {
			if (error) {
				reject(error);
				return;
			}
			Object.assign(req.session, { landingPage, landingUrl, anonymousId });
			resolve(oldId);
		});
	});
}

/** Logout: removes the session from the store and the cookie from the browser. */
export function destroySession(req, res): Promise<void> {
	return new Promise((resolve, reject) => {
		if (!req.session) {
			resolve();
			return;
		}
		req.session.destroy((error) => {
			if (error) {
				reject(error);
				return;
			}
			res.clearCookie('connect.sid', { path: '/' });
			resolve();
		});
	});
}

export default function (app) {
	let secret = config.sessionSecret;
	if (!secret) {
		if (config.mode === 'production' || config.mode === 'stage') {
			throw new Error('SESSION_SECRET is required in production and stage');
		}
		// Dev only: random per process, so sessions reset on restart.
		secret = crypto.randomBytes(32).toString('hex');
	}
	// Bounded store: expired sessions are pruned and the count is capped (default store never evicts).
	const MemoryStore = createMemoryStore(session);
	const SESSION_MAX_AGE_MS = DAY_MS;
	const deployed = config.mode === 'production' || config.mode === 'stage';
	const sess = {
		// `secure` when deployed, except plain http on this machine (local production build).
		cookie: (req) => ({
			maxAge: SESSION_MAX_AGE_MS,
			httpOnly: true,
			sameSite: 'lax',
			secure: deployed && (req.secure || !LOCAL_HOSTS.includes(req.hostname)),
		}),
		secret,
		resave: false,
		saveUninitialized: true,
		store: new MemoryStore({ checkPeriod: HOUR_MS, max: MAX_SESSIONS, ttl: SESSION_MAX_AGE_MS }),
	};
	if (app.get('env') === 'production') {
		app.set('trust proxy', 1); // trust first proxy
	}
	if (config.mode === 'stage') {
		// Stage does not trust the proxy for `req.ip`; the cookie still has to see its https.
		sess.proxy = true;
	}

	const withSession = session(sess);
	app.use((req, res, next) => (isBot(req) ? next() : withSession(req, res, next)));

	// Where the visit began: the first page asked, not an API call. Sent with a lead.
	app.use((req, _res, next) => {
		const page = req.method === 'GET' && !/^\/api(\/|$)/i.test(req.path);
		if (page && req.session && !req.session.landingPage) {
			req.session.landingPage = req.path;
			req.session.landingUrl = req.protocol + '://' + req.get('host') + req.originalUrl;
		}
		next();
	});
}
