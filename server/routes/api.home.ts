/**
 * `/api/home/*`: the signed-in user's claimed homes (docs/integration/apps/homeowner.md).
 * The user id comes from the session only. Logs carry step names, never ids or numbers.
 */
import express, { type Request, type RequestHandler, type Response } from 'express';
import { createLimiter, guard } from '../middleware/guard.js';
import { checkBody, privately, signedIn } from '../middleware/private.js';
import { sessionUserId } from '../middleware/session.js';
import { soa } from '../soa/index.js';
import { logStep } from '../utils/requestLog.js';
import { sendResult } from '../utils/sendResult.js';
import { fail, ok, type Result } from '../../helpers/types/result.js';
import type { HomeLoanInput, OwnedHome } from '../../helpers/types/home.js';
import { isDay, isObject, isPropertyId } from '../../helpers/validate.js';

const RATE = { max: 30 };
const MAX_LOANS = 5;

const isAmount = (max: number) => (value: unknown) =>
	typeof value === 'number' && value >= 0 && value <= max;

/** The only fields a loan may have; each may also be `null`. */
const LOAN_FIELDS: Record<string, (value: unknown) => boolean> = {
	id: (value) => typeof value === 'string' && /^[\w-]{1,64}$/.test(value),
	balance: isAmount(1e9),
	rate: isAmount(100),
	years: (value) => Number.isInteger(value) && isAmount(50)(value) && value !== 0,
	startDate: isDay,
	monthlyPayment: isAmount(1e7),
};

const isLoan = (loan: unknown): loan is HomeLoanInput =>
	isObject(loan) &&
	Object.entries(loan).every(
		([name, value]) =>
			Object.hasOwn(LOAN_FIELDS, name) && (value === null || LOAN_FIELDS[name](value)),
	);

const isLoans = (loans: unknown) =>
	Array.isArray(loans) && loans.length <= MAX_LOANS && loans.every(isLoan);

export function createHomeRouter() {
	const router = express.Router();
	// `guard` is for POST (origin, body); a GET takes only its counter.
	const limited = createLimiter(RATE);

	const answer =
		(step: string, call: (userId: string, req: Request) => Promise<Result<OwnedHome[]>>) =>
		async (req: Request, res: Response, next: express.NextFunction) => {
			try {
				const result = await call(sessionUserId(req)!, req);
				logStep(step, { done: result.ok });
				sendResult(res, result.ok ? ok({ homes: result.data }) : result);
			} catch (error) {
				next(error);
			}
		};

	const change = (
		path: string,
		call: (userId: string, req: Request) => Promise<Result<OwnedHome[]>>,
		withLoans = false,
	) => {
		const rules = { propertyId: isPropertyId, ...(withLoans && { loans: isLoans }) };
		router.post(
			`/${path}`,
			privately,
			guard({ rate: RATE }),
			signedIn,
			checkBody(rules),
			answer(`home.${path}`, call),
		);
	};

	/**
	 * @openapi
	 * /home/list:
	 *   get:
	 *     summary: The signed-in user's claimed homes
	 *     responses:
	 *       200: { description: "`{ homes }`" }
	 *       401: { description: login_required }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Home]
	 */
	router.get(
		'/list',
		privately,
		(req, res, next) => {
			if (limited(req.ip || '-')) sendResult(res, fail('too_many'));
			else next();
		},
		signedIn,
		answer('home.list', (userId) => soa.homeowner.searchHomesByUserId(userId)),
	);

	/**
	 * @openapi
	 * /home/claim:
	 *   post:
	 *     summary: Claim a home (not a proof of ownership)
	 *     requestBody:
	 *       required: true
	 *       content:
	 *         application/json:
	 *           schema:
	 *             { type: object, required: [propertyId], properties: { propertyId: { type: string } } }
	 *     responses:
	 *       200: { description: "`{ homes }`" }
	 *       400: { description: invalid_input }
	 *       401: { description: login_required }
	 *       403: { description: "not_allowed: bad origin" }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Home]
	 */
	change('claim', (userId, req) => soa.homeowner.claimHome(userId, req.body.propertyId));

	/**
	 * @openapi
	 * /home/remove:
	 *   post:
	 *     summary: Remove a claimed home
	 *     requestBody:
	 *       required: true
	 *       content:
	 *         application/json:
	 *           schema:
	 *             { type: object, required: [propertyId], properties: { propertyId: { type: string } } }
	 *     responses:
	 *       200: { description: "`{ homes }`" }
	 *       400: { description: invalid_input }
	 *       401: { description: login_required }
	 *       503: { description: unavailable }
	 *     tags: [Home]
	 */
	change('remove', (userId, req) => soa.homeowner.removeHome(userId, req.body.propertyId));

	/**
	 * @openapi
	 * /home/save:
	 *   post:
	 *     summary: Save the loans of a claimed home
	 *     requestBody:
	 *       required: true
	 *       content:
	 *         application/json:
	 *           schema:
	 *             type: object
	 *             required: [propertyId, loans]
	 *             properties:
	 *               propertyId: { type: string }
	 *               loans:
	 *                 type: array
	 *                 maxItems: 5
	 *                 description: "`{ id, balance, rate, years, startDate, monthlyPayment }`, each optional"
	 *                 items: { type: object }
	 *     responses:
	 *       200: { description: "`{ homes }`" }
	 *       400: { description: invalid_input }
	 *       401: { description: login_required }
	 *       503: { description: unavailable }
	 *     tags: [Home]
	 */
	change(
		'save',
		(userId, req) => soa.homeowner.saveHomeLoans(userId, req.body.propertyId, req.body.loans),
		true,
	);

	return router;
}

export default createHomeRouter();
