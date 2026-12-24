/** `/api/rates/*`: mortgage rate estimate (docs/integration/apps/rates.md). */
import express, { type Request, type Response, type NextFunction } from 'express';
import { createLimiter } from '../middleware/guard.js';
import { soa } from '../soa/index.js';
import { logStep } from '../utils/requestLog.js';
import { sendResult } from '../utils/sendResult.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { fail } from '../../helpers/types/result.js';
import { LOAN_YEARS } from '../../helpers/types/rates.js';
import { isValidStateCode } from '../../helpers/geo.js';

const RATE = { max: 30 };

export function createRatesRouter() {
	const router = express.Router();
	// `guard` is for POST (origin, body); a GET takes only its counter.
	const limited = createLimiter(RATE);

	/**
	 * @openapi
	 * /rates/get:
	 *   get:
	 *     summary: Estimated mortgage rate in a state
	 *     parameters:
	 *       - { in: query, name: state, required: true, schema: { type: string, example: TX } }
	 *       - { in: query, name: years, required: true, schema: { type: integer, enum: [15, 20, 30] } }
	 *     responses:
	 *       200: { description: "`{ rate, date }`" }
	 *       400: { description: invalid_input }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Rates]
	 */
	router.get('/get', async (req: Request, res: Response, next: NextFunction) => {
		res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
		if (limited(req.ip || '-')) return sendResult(res, fail('too_many'));
		const { state, years } = req.query;
		const term = LOAN_YEARS.find((n) => String(n) === years);
		if (!isValidStateCode(state) || !term) {
			return sendResult(
				res,
				fail('invalid_input', {
					...(!isValidStateCode(state) && { state: 'invalid' }),
					...(!term && { years: 'invalid' }),
				}),
			);
		}
		try {
			const result = await soa.rates.searchRateByState((state as string).toUpperCase(), term);
			logStep('rates.get', { found: result.ok });
			sendResult(res, result);
		} catch (error) {
			next(error);
		}
	});

	return router;
}

export default createRatesRouter();
