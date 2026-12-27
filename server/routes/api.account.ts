/**
 * `/api/me`, `/api/user/*` (sign-in, sign-up, password, phone) and `/api/profile/*`
 * (docs/integration/account/).
 * The user id comes from the session only. Never log email, name, phone, code, password or token.
 */
import express, { type Request, type Response } from 'express';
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
import { answer, sendResult } from '../utils/sendResult.js';
import { moveWorkflows } from '../utils/workflowStore.js';
import { fail, ok, type Result } from '../../helpers/types/result.js';
import type { CodeChannel, PendingActivation, SessionUser } from '../../helpers/types/user.js';
import {
	isCode,
	isEmailField,
	isObject,
	isPassword,
	isPhoneNumber,
	isText,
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

/** A password as typed: at most 200 characters; a new one also has a minimum. */
const password = (value: unknown) => isText(200)(value);
const newPassword = (value: unknown) => password(value) && isPassword(value);
const phone = (value: unknown) => typeof value === 'string' && isPhoneNumber(value);
const code = (value: unknown) => typeof value === 'string' && isCode(value);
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
		run: (req: AccountRequest, res: Response) => Promise<Result<unknown>>,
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

	const handle = (
		step: string,
		run: (req: AccountRequest, res: Response) => Promise<Result<unknown>>,
	) => answer(`account.${step}`, run);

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
	 * /user/logout:
	 *   post:
	 *     summary: End the session. Send `{}` as JSON.
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       403: { description: "not_allowed: bad origin" }
	 *     tags: [Account]
	 */
	router.post(
		'/user/logout',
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
	 * /user/email/check:
	 *   post:
	 *     summary: How an `email` can sign in
	 *     responses:
	 *       200: { description: "`{ exists, hasPassword, emailVerified, phoneVerified, phoneLast4 }`" }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Account]
	 */
	post('/user/email/check', 'emailCheck', 10, { email: isEmailField }, async (req) => {
		if (!req.session) return fail('not_allowed');
		const result = await soa.user.searchAccountByEmail(lower(req.body.email));
		if (!result.ok) return result;
		// Only an account that waits for activation is remembered, for the mail.
		if (result.data.pendingId) req.session.activationId = result.data.pendingId;
		else delete req.session.activationId;
		return ok(result.data.check);
	});

	/**
	 * @openapi
	 * /user/login:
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
	post('/user/login', 'login', 10, { email: isEmailField, password }, (req) =>
		signIn(req, () => soa.user.searchUserByPassword(req.body.email.trim(), req.body.password)),
	);

	/**
	 * @openapi
	 * /user/signup:
	 *   post:
	 *     summary: Make an account for an `email`; the user service mails the activation link
	 *     responses:
	 *       200: { description: "`{ ok: true }`. Signs nobody in" }
	 *       409: { description: already_exists }
	 *     tags: [Account]
	 */
	post('/user/signup', 'signup', 5, { email: isEmailField }, async (req) => {
		if (!req.session) return fail('not_allowed');
		const result = await soa.user.addUser(lower(req.body.email));
		if (!result.ok) return result;
		req.session.activationId = result.data;
		return ok(undefined);
	});

	/** A one-time code by one channel; an unknown email answers the same. */
	function codeSender(by: CodeChannel) {
		post(`/user/otp/${by}`, `otp.${by}`, 3, { email: isEmailField }, async (req) => {
			if (!req.session) return fail('not_allowed');
			const address = lower(req.body.email);
			req.session.codeRequest = { email: address };
			return soa.user.sendCode(by, address, {
				// The upstream puts the token where `{0}` is. From config, never the `Host` header.
				returnUri: `${config.appHost}/?token={0}`,
				redirectUri: `${config.appHost}/`,
			});
		});
		post(`/user/otp/${by}/verify`, `otp.${by}.verify`, 10, { email: isEmailField, code }, (req) => {
			const address = lower(req.body.email);
			if (req.session?.codeRequest?.email !== address) {
				return Promise.resolve(fail('code_expired'));
			}
			return signIn(req, () => soa.user.searchUserByCode(by, address, req.body.code));
		});
	}

	/**
	 * @openapi
	 * /user/otp/email:
	 *   post:
	 *     summary: Email a one-time code and sign-in link (`email`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also for an unknown email" }
	 *       429: { description: too_many }
	 *     tags: [Account]
	 * /user/otp/email/verify:
	 *   post:
	 *     summary: Sign in with the emailed code (`email, code`), in the session that asked for it
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       400: { description: "code_wrong or code_expired" }
	 *     tags: [Account]
	 */
	codeSender('email');

	/**
	 * @openapi
	 * /user/otp/phone:
	 *   post:
	 *     summary: Text a one-time code to the verified phone of an `email`
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also for an unknown email" }
	 *       429: { description: too_many }
	 *     tags: [Account]
	 * /user/otp/phone/verify:
	 *   post:
	 *     summary: Sign in with the texted code (`email, code`), in the session that asked for it
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       400: { description: "code_wrong or code_expired" }
	 *     tags: [Account]
	 */
	codeSender('phone');

	/**
	 * @openapi
	 * /user/otp/email/link:
	 *   post:
	 *     summary: Sign in with the `token` of an emailed link, in the session that asked for it
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       400: { description: code_expired }
	 *     tags: [Account]
	 */
	post('/user/otp/email/link', 'otp.email.link', 10, { token }, (req) => {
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
	 * /user/password/forgot:
	 *   post:
	 *     summary: Email a reset link (`email`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also for an unknown email" }
	 *     tags: [Account]
	 */
	post('/user/password/forgot', 'passwordForgot', 3, { email: isEmailField }, (req) =>
		soa.user.sendPasswordReset(lower(req.body.email)),
	);

	/**
	 * @openapi
	 * /user/password/reset:
	 *   post:
	 *     summary: Set a new password with the link's `token`
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       400: { description: code_expired }
	 *     tags: [Account]
	 */
	post('/user/password/reset', 'passwordReset', 10, { token, password: newPassword }, (req) =>
		soa.user.setPasswordByToken(req.body.token, req.body.password),
	);

	/**
	 * @openapi
	 * /user/password/change:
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
		'/user/password/change',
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
	 * /user/activate:
	 *   post:
	 *     summary: Activate with the emailed `token`, set the `password` and sign in
	 *     responses:
	 *       200: { description: "`{ user }`" }
	 *       400: { description: code_expired }
	 *       403: { description: "not_activated: failed, this session can ask for a new email" }
	 *       503: { description: "unavailable; the password may be saved, nobody is signed in" }
	 *     tags: [Account]
	 */
	post('/user/activate', 'activate', 10, { token, password: newPassword }, async (req) => {
		if (!req.session) return fail('not_allowed');
		const activated = await soa.user.activateByToken(req.body.token, req.body.password);
		if (!activated.ok) {
			const waiting = activated.error.code === 'code_expired' && req.session.activationId;
			return waiting ? fail('not_activated') : activated;
		}
		delete req.session.activationId;
		// Signed in only by a real login with the new password.
		return signIn(req, async () => {
			const profile = await soa.user.searchProfileById(activated.data);
			if (!profile.ok) return profile;
			const { email } = profile.data;
			return email ? soa.user.searchUserByPassword(email, req.body.password) : fail('unavailable');
		});
	});

	/**
	 * @openapi
	 * /user/activation/send:
	 *   post:
	 *     summary: Send the activation email again. Send `{}` as JSON.
	 *     responses:
	 *       200: { description: "`{ ok: true }`, also when this session waits for none" }
	 *       429: { description: too_many }
	 *     tags: [Account]
	 */
	post('/user/activation/send', 'activationSend', 3, {}, async (req) => {
		const userId = req.session?.activationId;
		return userId ? soa.user.sendActivation(userId) : ok(undefined);
	});

	/**
	 * @openapi
	 * /user/phone:
	 *   post:
	 *     summary: Text a code to a new `phone` (10 digits) of the signed-in user
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       400: { description: invalid_input }
	 *       401: { description: login_required }
	 *       429: { description: too_many }
	 *     tags: [Account]
	 */
	post(
		'/user/phone',
		'phoneSend',
		3,
		{ phone },
		(req) => soa.user.sendPhoneCode(sessionUserId(req)!, req.body.phone),
		{ signed: true },
	);

	/**
	 * @openapi
	 * /user/phone/verify:
	 *   post:
	 *     summary: Save the phone with the texted `code`
	 *     responses:
	 *       200: { description: "`{ profile }`" }
	 *       400: { description: code_wrong }
	 *       401: { description: login_required }
	 *     tags: [Account]
	 */
	post(
		'/user/phone/verify',
		'phoneVerify',
		10,
		{ code },
		async (req) => {
			const result = await soa.user.savePhoneByCode(sessionUserId(req)!, req.body.code);
			return result.ok ? ok({ profile: result.data }) : result;
		},
		{ signed: true },
	);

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
	 *     summary: Change `firstName` or `lastName`; a phone changes by code (`/user/phone`)
	 *     responses:
	 *       200: { description: "`{ profile }`" }
	 *       401: { description: login_required }
	 *     tags: [Account]
	 */
	post(
		'/profile/save',
		'profileSave',
		20,
		{ firstName: isText(50), lastName: isText(50) },
		async (req) => {
			if (!isObject(req.body) || !Object.keys(req.body).length) return fail('invalid_input');
			const result = await soa.user.saveProfile(sessionUserId(req)!, req.body);
			if (!result.ok) return result;
			const { firstName } = req.body as { firstName?: string };
			if (firstName) req.session!.user!.firstName = firstName;
			return ok({ profile: result.data });
		},
		{ optional: ['firstName', 'lastName'], signed: true },
	);

	return router;
}

export default createAccountRouter();
