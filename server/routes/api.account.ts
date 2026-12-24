/**
 * Sign in, password, profile, `/api/me` and `/api/logout` (docs/integration/account/).
 * The user id comes from the session only. Never log email, name, phone, code, password or token.
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import config from '../config.js';
import { guard } from '../middleware/guard.js';
import { checkBody, privately, signedIn } from '../middleware/private.js';
import {
	destroySession,
	regenerateSession,
	sessionUser,
	sessionUserId,
} from '../middleware/session.js';
import { soa } from '../soa/index.js';
import { sendResult } from '../utils/sendResult.js';
import { logStep } from '../utils/requestLog.js';
import { moveWorkflows } from '../utils/workflowStore.js';
import { fail, ok, type Result } from '../../helpers/types/result.js';
import type { PendingActivation, SessionUser } from '../../helpers/types/user.js';
import {
	isCode,
	isEmail,
	isObject,
	isPassword,
	isPhoneNumber,
	type FieldRules,
} from '../../helpers/validate.js';

type AccountSession = {
	user?: SessionUser;
	/** The code or link this session asked for: only it may finish. */
	codeRequest?: { email: string };
	/** An account of this session that waits for activation: for the email only. */
	activationId?: string;
};
type AccountRequest = Request & { session?: AccountSession; sessionID: string };

const text = (max: number) => (value: unknown) =>
	typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const email = (value: unknown) => text(200)(value) && isEmail(value);
/** A password as typed: at most 200 characters; a new one also has a minimum. */
const password = (value: unknown) => text(200)(value);
const newPassword = (value: unknown) => password(value) && isPassword(value);
const phone = (value: unknown) => typeof value === 'string' && isPhoneNumber(value);
const code = (value: unknown) => typeof value === 'string' && isCode(value);
const channel = (value: unknown) => value === 'email' || value === 'phone';
/** A one-time token goes into an upstream path: a digit is required, so the curl log masks it. */
const token = (value: unknown) =>
	typeof value === 'string' && /^(?=.*\d)[\w.~-]{8,1024}$/.test(value);

const lower = (value: string) => value.trim().toLowerCase();

export function createAccountRouter() {
	const router = express.Router();

	/** One POST: private answer, origin and rate checks, known fields, then `run`. */
	function post(
		path: string,
		step: string,
		max: number,
		rules: FieldRules,
		run: (req: AccountRequest, res: Response) => Promise<Result<unknown> | void>,
		{ optional, signed }: { optional?: string[]; signed?: boolean } = {},
	) {
		router.post(
			path,
			privately,
			guard({ rate: { max } }),
			...(signed ? [signedIn] : []),
			checkBody(rules, optional),
			handle(step, run),
		);
	}

	function handle(
		step: string,
		run: (req: AccountRequest, res: Response) => Promise<Result<unknown> | void>,
	) {
		return async (req: Request, res: Response, next: NextFunction) => {
			try {
				const result = await run(req as AccountRequest, res);
				logStep(`account.${step}`, { done: result ? result.ok : true });
				if (result) sendResult(res, result);
			} catch (error) {
				next(error);
			}
		};
	}

	/**
	 * Every way in ends here: a new session id, then the user. An account that is not activated
	 * signs nobody in.
	 */
	async function signIn(
		req: AccountRequest,
		search: () => Promise<Result<SessionUser | PendingActivation>>,
	): Promise<Result<unknown>> {
		// Bots have no session: nothing is asked upstream for them.
		if (!req.session) return fail('not_allowed');
		const result = await search();
		if (!result.ok) return result;
		if ('activationId' in result.data) {
			req.session.activationId = result.data.activationId;
			return fail('not_activated');
		}
		const oldId = await regenerateSession(req);
		moveWorkflows(oldId, req.sessionID);
		req.session!.user = result.data;
		return ok({ user: sessionUser(req) });
	}

	/**
	 * @openapi
	 * /me:
	 *   get:
	 *     summary: The signed-in user
	 *     responses:
	 *       200: { description: "`{ user: { firstName } }`, or `{ user: null }`" }
	 *     tags: [Account]
	 */
	router.get('/me', privately, (req: Request, res: Response) => {
		sendResult(res, ok({ user: sessionUser(req) }));
	});

	/**
	 * @openapi
	 * /logout:
	 *   post:
	 *     summary: End the session. Send `{}` as JSON.
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       403: { description: "not_allowed: bad origin" }
	 *     tags: [Account]
	 */
	router.post(
		'/logout',
		privately,
		guard(),
		checkBody({}),
		handle('logout', async (req, res) => {
			await destroySession(req, res);
			return ok(undefined);
		}),
	);

	/**
	 * @openapi
	 * /login:
	 *   post:
	 *     summary: Sign in with `email, password`
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       401: { description: wrong_login }
	 *       403: { description: "not_activated: check the email" }
	 *       409: { description: use_google }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Account]
	 */
	post('/login', 'login', 10, { email, password }, (req) =>
		signIn(req, () => soa.user.searchUserByPassword(req.body.email.trim(), req.body.password)),
	);

	/**
	 * @openapi
	 * /signup:
	 *   post:
	 *     summary: Make an account (`email, password, firstName, lastName, phone?`) and sign in
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       409: { description: already_exists }
	 *     tags: [Account]
	 */
	post(
		'/signup',
		'signup',
		5,
		{ email, password: newPassword, firstName: text(50), lastName: text(50), phone },
		(req) => signIn(req, () => soa.user.addUser(req.body)),
		{ optional: ['phone'] },
	);

	/**
	 * @openapi
	 * /code/send:
	 *   post:
	 *     summary: Send a one-time code (`channel` email or phone, `email`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also for an unknown email" }
	 *       429: { description: too_many }
	 *     tags: [Account]
	 */
	post('/code/send', 'codeSend', 3, { channel, email }, async (req) => {
		if (!req.session) return fail('not_allowed');
		const address = lower(req.body.email);
		req.session.codeRequest = { email: address };
		return soa.user.sendCode(req.body.channel, address, {
			// The upstream puts the token where `{0}` is. From config, never the `Host` header.
			returnUri: `${config.appHost}/?token={0}`,
			redirectUri: `${config.appHost}/`,
		});
	});

	/**
	 * @openapi
	 * /code/verify:
	 *   post:
	 *     summary: Sign in with a code (`channel, email, code`), in the session that asked for it
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       400: { description: "code_wrong or code_expired" }
	 *     tags: [Account]
	 */
	post('/code/verify', 'codeVerify', 10, { channel, email, code }, (req) => {
		const address = lower(req.body.email);
		if (req.session?.codeRequest?.email !== address) {
			return Promise.resolve(fail('code_expired'));
		}
		return signIn(req, () => soa.user.searchUserByCode(req.body.channel, address, req.body.code));
	});

	/**
	 * @openapi
	 * /code/link:
	 *   post:
	 *     summary: Sign in with the `token` of an emailed link, in the session that asked for it
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       400: { description: code_expired }
	 *     tags: [Account]
	 */
	post('/code/link', 'codeLink', 10, { token }, (req) => {
		const asked = req.session?.codeRequest?.email;
		// Checked first, so another browser does not use the token up.
		if (!asked) return Promise.resolve(fail('code_expired'));
		return signIn(req, async () => {
			const result = await soa.user.searchUserByLink(req.body.token);
			if (result.ok && lower(result.data.email) !== asked) return fail('code_expired');
			return result;
		});
	});

	/**
	 * @openapi
	 * /password/forgot:
	 *   post:
	 *     summary: Email a reset link (`email`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also for an unknown email" }
	 *     tags: [Account]
	 */
	post('/password/forgot', 'passwordForgot', 3, { email }, (req) =>
		soa.user.sendPasswordReset(lower(req.body.email)),
	);

	/**
	 * @openapi
	 * /password/reset:
	 *   post:
	 *     summary: Set a new password with the link's `token`
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       400: { description: code_expired }
	 *     tags: [Account]
	 */
	post('/password/reset', 'passwordReset', 10, { token, password: newPassword }, (req) =>
		soa.user.setPasswordByToken(req.body.token, req.body.password),
	);

	/**
	 * @openapi
	 * /password/change:
	 *   post:
	 *     summary: Email the signed-in user a link to set a new password. Send `{}` as JSON.
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       401: { description: login_required }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Account]
	 */
	post(
		'/password/change',
		'passwordChange',
		3,
		{},
		async (req) => {
			const address = req.session!.user!.email;
			return address ? soa.user.sendOwnPasswordReset(address) : fail('unavailable');
		},
		{ signed: true },
	);

	/**
	 * @openapi
	 * /account/activate:
	 *   post:
	 *     summary: Activate an account with the emailed `token`. Signs nobody in.
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       400: { description: code_expired }
	 *       403: { description: "not_activated: failed, this session can ask for a new email" }
	 *     tags: [Account]
	 */
	post('/account/activate', 'activate', 10, { token }, async (req) => {
		const result = await soa.user.activateByToken(req.body.token);
		if (result.ok) delete req.session?.activationId;
		else if (result.error.code === 'code_expired' && req.session?.activationId) {
			return fail('not_activated');
		}
		return result;
	});

	/**
	 * @openapi
	 * /activation/send:
	 *   post:
	 *     summary: Send the activation email again. Send `{}` as JSON.
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also when this session waits for none" }
	 *       429: { description: too_many }
	 *     tags: [Account]
	 */
	post('/activation/send', 'activationSend', 3, {}, async (req) => {
		const userId = req.session?.activationId;
		return userId ? soa.user.sendActivation(userId) : ok(undefined);
	});

	/**
	 * @openapi
	 * /profile/get:
	 *   get:
	 *     summary: The signed-in user's profile
	 *     responses:
	 *       200: { description: "`{ profile: { firstName, lastName, email, phone } }`" }
	 *       401: { description: login_required }
	 *     tags: [Account]
	 */
	router.get(
		'/profile/get',
		privately,
		signedIn,
		handle('profileGet', async (req) => {
			const result = await soa.user.searchProfileById(sessionUserId(req)!);
			return result.ok ? ok({ profile: result.data }) : result;
		}),
	);

	/**
	 * @openapi
	 * /profile/save:
	 *   post:
	 *     summary: Change `firstName`, `lastName` or `phone`
	 *     responses:
	 *       200: { description: "`{ profile }`" }
	 *       401: { description: login_required }
	 *     tags: [Account]
	 */
	post(
		'/profile/save',
		'profileSave',
		20,
		{ firstName: text(50), lastName: text(50), phone },
		async (req) => {
			if (!isObject(req.body) || !Object.keys(req.body).length) return fail('invalid_input');
			const result = await soa.user.saveProfile(sessionUserId(req)!, req.body);
			if (!result.ok) return result;
			const { firstName } = req.body as { firstName?: string };
			if (firstName) req.session!.user!.firstName = firstName;
			return ok({ profile: result.data });
		},
		{ optional: ['firstName', 'lastName', 'phone'], signed: true },
	);

	return router;
}

export default createAccountRouter();
