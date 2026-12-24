/**
 * Checks for a POST route that opts in (docs/integration/api/security.md, "Every POST"):
 * origin, content type, rate limit, body size. Use: `router.post(path, guard(options), handler)`.
 */
import express, { type ErrorRequestHandler, type Request, type RequestHandler } from 'express';
import config from '../config.js';
import { sendResult } from '../utils/sendResult.js';
import { fail } from '../../helpers/types/result.js';
import { MINUTE_MS } from '../../helpers/time.js';

const MAX_KEYS = 10_000;
const JSON_TYPE = /^application\/json\s*(;|$)/i;

/** In memory, one server. The returned function counts a hit and says if `key` is over `max`. */
export function createLimiter({ max, windowMs = MINUTE_MS, maxKeys = MAX_KEYS }: LimiterOptions) {
	const hits = new Map<string, { n: number; start: number }>();
	return (key: string, now = Date.now()) => {
		const hit = hits.get(key);
		if (hit && now - hit.start < windowMs) {
			return ++hit.n > max;
		}
		// Re-insert, so the first key is always the oldest window.
		hits.delete(key);
		if (hits.size >= maxKeys) {
			hits.delete(hits.keys().next().value!);
		}
		hits.set(key, { n: 1, start: now });
		return false;
	};
}

export interface LimiterOptions {
	max: number;
	windowMs?: number;
	maxKeys?: number;
}

export interface GuardOptions {
	/** Left out: no rate limit. */
	rate?: LimiterOptions;
	/** Rate limit key; the client IP by default. */
	key?: (req: Request) => string;
	maxBody?: string;
}

/** The rate limit of a GET, by client IP (`guard` is for POST). Own counters, as `guard`. */
export function limit(rate: LimiterOptions): RequestHandler {
	const limited = createLimiter(rate);
	return (req, res, next) => {
		if (limited(req.ip || '-')) sendResult(res, fail('too_many'));
		else next();
	};
}

/** Each call has its own counters, so call it once per route. */
export function guard({ rate, key = (req) => req.ip || '-', maxBody = '8kb' }: GuardOptions = {}) {
	const limited = rate && createLimiter(rate);
	const check: RequestHandler = (req, res, next) => {
		if (!config.postOrigins.includes(req.headers.origin || '')) {
			sendResult(res, fail('not_allowed'));
		} else if (!JSON_TYPE.test(req.headers['content-type'] || '')) {
			sendResult(res, fail('invalid_input'));
		} else if (limited?.(key(req))) {
			sendResult(res, fail('too_many'));
		} else {
			next();
		}
	};
	// Too large or not JSON: our shape, not the Express error page.
	const badBody: ErrorRequestHandler = (error, _req, res, next) => {
		if (error.status >= 400 && error.status < 500) {
			sendResult(res, fail('invalid_input'));
		} else {
			next(error);
		}
	};
	return [check, express.json({ limit: maxBody }), badBody];
}
