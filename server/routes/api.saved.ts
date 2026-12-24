/** `/api/favorite/*` and `/api/search/*`: what the signed-in user saved. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { guard } from '../middleware/guard.js';
import { checkBody, privately, signedIn } from '../middleware/private.js';
import { keepFavoriteIds, sessionFavoriteIds, sessionUserId } from '../middleware/session.js';
import { soa } from '../soa/index.js';
import { sendResult } from '../utils/sendResult.js';
import { logStep } from '../utils/requestLog.js';
import { ok, type Result } from '../../helpers/types/result.js';
import { getSearchUrlByLink } from '../../helpers/searchLink.js';
import { isPropertyId, type FieldRules } from '../../helpers/validate.js';

const RATE = { max: 30 };
type Run = (userId: string, req: Request) => Promise<Result<unknown>>;

const name = (value: unknown) =>
	typeof value === 'string' && value.trim().length > 0 && value.length <= 80;
const url = (value: unknown) => getSearchUrlByLink(value) !== null;

export function createSavedRouter() {
	const router = express.Router();

	const handle =
		(step: string, run: Run) => async (req: Request, res: Response, next: NextFunction) => {
			try {
				const result = await run(sessionUserId(req)!, req);
				logStep(step, { done: result.ok });
				sendResult(res, result);
			} catch (error) {
				next(error);
			}
		};
	const get = (path: string, step: string, run: Run) =>
		router.get(path, privately, signedIn, handle(step, run));
	const post = (path: string, step: string, rules: FieldRules, run: Run) =>
		router.post(
			path,
			privately,
			guard({ rate: RATE }),
			signedIn,
			checkBody(rules),
			handle(step, run),
		);
	const items = <T>(result: Result<T[]>) => (result.ok ? ok({ items: result.data }) : result);

	/**
	 * @openapi
	 * /favorite/list:
	 *   get:
	 *     summary: Favorite homes
	 *     responses:
	 *       200: { description: "`{ items: [{ propertyId, listing }] }`; `listing` may be null" }
	 *       401: { description: login_required }
	 *     tags: [Saved]
	 */
	get('/favorite/list', 'favorite.list', async (userId, req) => {
		const result = await soa.user.searchFavoritesById(userId);
		if (result.ok) {
			keepFavoriteIds(
				req,
				result.data.map((item) => item.propertyId),
			);
		}
		return items(result);
	});

	/** Add or remove, and keep the ids of the session in step. */
	const change = async (userId: string, req: Request, on: boolean) => {
		const { propertyId } = req.body;
		const call = on ? soa.user.addFavorite : soa.user.removeFavorite;
		const result = await call(userId, propertyId);
		const ids = sessionFavoriteIds(req);
		if (result.ok && ids) {
			const others = ids.filter((id) => id !== propertyId);
			keepFavoriteIds(req, on ? [...others, propertyId] : others);
		}
		return result;
	};

	/**
	 * @openapi
	 * /favorite/add:
	 *   post:
	 *     summary: Add a favorite (`propertyId`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       401: { description: login_required }
	 *     tags: [Saved]
	 */
	post('/favorite/add', 'favorite.add', { propertyId: isPropertyId }, (userId, req) =>
		change(userId, req, true),
	);

	/**
	 * @openapi
	 * /favorite/remove:
	 *   post:
	 *     summary: Remove a favorite (`propertyId`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       401: { description: login_required }
	 *     tags: [Saved]
	 */
	post('/favorite/remove', 'favorite.remove', { propertyId: isPropertyId }, (userId, req) =>
		change(userId, req, false),
	);

	/**
	 * @openapi
	 * /search/list:
	 *   get:
	 *     summary: Saved searches
	 *     responses:
	 *       200: { description: "`{ items: [{ searchId, name, url }] }`" }
	 *       401: { description: login_required }
	 *     tags: [Saved]
	 */
	get('/search/list', 'search.list', async (userId) =>
		items(await soa.user.searchSavedSearchesById(userId)),
	);

	/**
	 * @openapi
	 * /search/save:
	 *   post:
	 *     summary: Save a search (`name`, `url` a search path of this site)
	 *     responses:
	 *       200: { description: "`{ searchId }`" }
	 *       400: { description: invalid_input }
	 *       401: { description: login_required }
	 *       409: { description: already_exists }
	 *     tags: [Saved]
	 */
	post('/search/save', 'search.save', { name, url }, (userId, req) =>
		soa.user.addSavedSearch(userId, req.body.name.trim(), getSearchUrlByLink(req.body.url)!),
	);

	/**
	 * @openapi
	 * /search/remove:
	 *   post:
	 *     summary: Remove a saved search (`searchId`)
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       401: { description: login_required }
	 *     tags: [Saved]
	 */
	post('/search/remove', 'search.remove', { searchId: isPropertyId }, (userId, req) =>
		soa.user.removeSavedSearch(userId, req.body.searchId),
	);

	return router;
}

export default createSavedRouter();
