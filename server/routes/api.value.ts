/** `/api/value/*`: estimated home value (docs/integration/apps/valuation.md). */
import express, { type RequestHandler } from 'express';
import { limit } from '../middleware/guard.js';
import { soa } from '../soa/index.js';
import { answer, sendResult } from '../utils/sendResult.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { fail } from '../../helpers/types/result.js';
import { isPropertyId } from '../../helpers/validate.js';

const RATE = { max: 30 };

const notStored: RequestHandler = (_req, res, next) => {
	res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
	next();
};
const checkQuery: RequestHandler = (req, res, next) => {
	if (isPropertyId(req.query.propertyId)) next();
	else sendResult(res, fail('invalid_input', { propertyId: 'required' }));
};

export function createValueRouter() {
	const router = express.Router();
	/**
	 * @openapi
	 * /value/get:
	 *   get:
	 *     summary: Estimated value and range of a home
	 *     parameters:
	 *       - { in: query, name: propertyId, required: true, schema: { type: string } }
	 *     responses:
	 *       200: { description: "`{ value, low, high, date }`; `date` is an ISO timestamp" }
	 *       400: { description: invalid_input }
	 *       404: { description: "not_found: no value to show" }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Value]
	 */
	router.get(
		'/get',
		notStored,
		limit(RATE),
		checkQuery,
		// The answer's code only: never a number.
		answer(
			'value.get',
			(req) => soa.value.searchValueById(req.query.propertyId as string),
			({ ok }) => ({ found: ok }),
		),
	);

	return router;
}

export default createValueRouter();
