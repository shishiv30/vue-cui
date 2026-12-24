/** `/api/me` and `/api/logout`. Login routes come when the user service is verified (ACC-01). */
import express, { type NextFunction, type Request, type Response } from 'express';
import { guard } from '../middleware/guard.js';
import { destroySession, sessionUser } from '../middleware/session.js';
import { sendResult } from '../utils/sendResult.js';
import { logStep } from '../utils/requestLog.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { ok } from '../../helpers/types/result.js';

const router = express.Router();

/**
 * @openapi
 * /me:
 *   get:
 *     summary: The signed-in user
 *     responses:
 *       200: { description: "`{ user: { firstName } }`, or `{ user: null }`" }
 *     tags: [Account]
 */
router.get('/me', (req: Request, res: Response) => {
	res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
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
router.post('/logout', guard(), async (req: Request, res: Response, next: NextFunction) => {
	res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
	try {
		await destroySession(req, res);
		logStep('account.logout');
		sendResult(res, ok(undefined));
	} catch (error) {
		next(error);
	}
});

export default router;
