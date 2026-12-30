/** `/api/favorite/*` and `/api/search/*`: what the signed-in user saved. */
import express from 'express';
import { guard } from '../middleware/guard.js';
import { authentication, type AuthRequest } from '../middleware/authentication.js';
import { checkBody, privately } from '../middleware/private.js';
import { keepFavoriteIds } from '../middleware/session.js';
import { soa } from '../soa/index.js';
import { answer } from '../utils/sendResult.js';
import { ok, type Result } from '../../helpers/types/result.js';
import { getSearchUrlByLink } from '../../helpers/searchLink.js';
import { isPropertyId, isText, type FieldRules } from '../../helpers/validate.js';

const RATE = { max: 30 };
type SavedRequest = AuthRequest<'userId' | 'favoriteIds'>;
type Run = (userId: string, req: SavedRequest) => Promise<Result<unknown>>;

const name = isText(80);
const url = (value: unknown) => getSearchUrlByLink(value) !== null;

export function createSavedRouter() {
	const router = express.Router();

	const handle = (step: string, run: Run) =>
		answer<SavedRequest>(step, (req) => run(req.auth.userId, req));
	const get = (path: string, step: string, run: Run) =>
		router.get(path, privately, authentication(['userId']), handle(step, run));
	const post = (
		path: string,
		step: string,
		rules: FieldRules,
		run: Run,
		keys: (keyof SavedRequest['auth'])[] = ['userId'],
	) =>
		router.post(
			path,
			privately,
			guard({ rate: RATE }),
			authentication(keys),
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
	const change = async (userId: string, req: SavedRequest, on: boolean) => {
		const { propertyId } = req.body;
		const call = on ? soa.user.addFavorite : soa.user.removeFavorite;
		const result = await call(userId, propertyId);
		const ids = req.auth.favoriteIds;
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
	post(
		'/favorite/add',
		'favorite.add',
		{ propertyId: isPropertyId },
		(userId, req) => change(userId, req, true),
		['userId', 'favoriteIds'],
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
	post(
		'/favorite/remove',
		'favorite.remove',
		{ propertyId: isPropertyId },
		(userId, req) => change(userId, req, false),
		['userId', 'favoriteIds'],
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
