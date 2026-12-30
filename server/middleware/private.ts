/** Steps of a route with private data. Use after `guard()`: `privately, guard(), authentication(), …`. */
import type { RequestHandler } from 'express';
import { sendResult } from '../utils/sendResult.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { fail } from '../../helpers/types/result.js';
import { getBadFieldsByBody, type FieldRules } from '../../helpers/validate.js';

/** Set first, so refusals are private too. */
export const privately: RequestHandler = (_req, res, next) => {
	res.set('Cache-Control', CACHE_CONTROL.PRIVATE_PAGE);
	next();
};

/** Known body fields only (`getBadFieldsByBody`). */
export const checkBody =
	(rules: FieldRules, optional?: string[]): RequestHandler =>
	(req, res, next) => {
		const fields = getBadFieldsByBody(req.body, rules, optional);
		if (fields) sendResult(res, fail('invalid_input', fields));
		else next();
	};
