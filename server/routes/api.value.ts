/** `/api/value/*`: estimated home value (docs/integration/apps/valuation.md). */
import express, { type Request, type Response, type NextFunction } from 'express';
import { createLimiter } from '../middleware/guard.js';
import { soa } from '../soa/index.js';
import { logStep } from '../utils/requestLog.js';
import { sendResult } from '../utils/sendResult.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { fail } from '../../helpers/types/result.js';

/** A home id as the urls carry it. */
const PROPERTY_ID = /^[\w-]{1,64}$/;
const RATE = { max: 30 };

export function createValueRouter() {
	const router = express.Router();
	// `guard` is for POST (origin, body); a GET takes only its counter.
	const limited = createLimiter(RATE);

	/**
	 * @openapi
	 * /value/get:
	 *   get:
	 *     summary: Estimated value and range of a home
	 *     parameters:
	 *       - { in: query, name: propertyId, required: true, schema: { type: string } }
	 *     responses:
	 *       200: { description: "`{ value, low, high, date }`" }
	 *       400: { description: invalid_input }
	 *       404: { description: "not_found: no value to show" }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Value]
	 */
	router.get('/get', async (req: Request, res: Response, next: NextFunction) => {
		res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
		if (limited(req.ip || '-')) return sendResult(res, fail('too_many'));
		const { propertyId } = req.query;
		if (typeof propertyId !== 'string' || !PROPERTY_ID.test(propertyId)) {
			return sendResult(res, fail('invalid_input', { propertyId: 'required' }));
		}
		try {
			const result = await soa.value.searchValueById(propertyId);
			// The answer's code only: never a number.
			logStep('value.get', { found: result.ok });
			sendResult(res, result);
		} catch (error) {
			next(error);
		}
	});

	return router;
}

export default createValueRouter();
