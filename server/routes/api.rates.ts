/** `/api/rates/*`: mortgage rate estimate (docs/integration/apps/rates.md). */
import express, { type RequestHandler } from 'express';
import { limit } from '../middleware/guard.js';
import { soa } from '../soa/index.js';
import { answer, sendResult } from '../utils/sendResult.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { fail } from '../../helpers/types/result.js';
import { LOAN_YEARS } from '../../helpers/types/rates.js';
import { isValidStateCode } from '../../helpers/geo.js';

const RATE = { max: 30 };

const getTermByYears = (years: unknown) => LOAN_YEARS.find((n) => String(n) === years);

const notStored: RequestHandler = (_req, res, next) => {
	res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
	next();
};
const checkQuery: RequestHandler = (req, res, next) => {
	const { state, years } = req.query;
	const term = getTermByYears(years);
	if (isValidStateCode(state) && term) return next();
	sendResult(
		res,
		fail('invalid_input', {
			...(!isValidStateCode(state) && { state: 'invalid' }),
			...(!term && { years: 'invalid' }),
		}),
	);
};

export function createRatesRouter() {
	const router = express.Router();
	/**
	 * @openapi
	 * /rates/get:
	 *   get:
	 *     summary: Estimated mortgage rate in a state
	 *     parameters:
	 *       - { in: query, name: state, required: true, schema: { type: string, example: TX } }
	 *       - { in: query, name: years, required: true, schema: { type: integer, enum: [15, 20, 30] } }
	 *     responses:
	 *       200: { description: "`{ rate, date }`; `date` is an ISO timestamp" }
	 *       400: { description: invalid_input }
	 *       429: { description: too_many }
	 *       503: { description: unavailable }
	 *     tags: [Rates]
	 */
	router.get(
		'/get',
		notStored,
		limit(RATE),
		checkQuery,
		answer(
			'rates.get',
			(req) =>
				soa.rates.searchRateByState(
					String(req.query.state).toUpperCase(),
					getTermByYears(req.query.years)!,
				),
			({ ok }) => ({ found: ok }),
		),
	);

	return router;
}

export default createRatesRouter();
