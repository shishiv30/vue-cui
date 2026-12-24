/** Steps of a route with private data. Use after `guard()`: `privately, guard(), signedIn, …`. */
import type { RequestHandler } from 'express';
import { sessionUserId } from './session.js';
import { sendResult } from '../utils/sendResult.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { fail } from '../../helpers/types/result.js';
import { getBadFieldsByBody, type FieldRules } from '../../helpers/validate.js';

/** Set first, so refusals are private too. */
export const privately: RequestHandler = (_req, res, next) => {
	res.set('Cache-Control', CACHE_CONTROL.PRIVATE_PAGE);
	next();
};

export const signedIn: RequestHandler = (req, res, next) => {
	if (sessionUserId(req)) next();
	else sendResult(res, fail('login_required'));
};

/** Known body fields only (`getBadFieldsByBody`). */
export const checkBody =
	(rules: FieldRules, optional?: string[]): RequestHandler =>
	(req, res, next) => {
		const fields = getBadFieldsByBody(req.body, rules, optional);
		if (fields) sendResult(res, fail('invalid_input', fields));
		else next();
	};
