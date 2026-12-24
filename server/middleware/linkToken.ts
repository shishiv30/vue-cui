/**
 * A page opened from an email link has a one-time `?token=` (`POST /api/code/link`) or `?reset=`
 * (`POST /api/password/reset`). Only the browser needs it, so it is cut off the request before anything can log, keep or render it, and
 * the page is private and sends no referrer. Mount before every other middleware that reads urls.
 */
import type { NextFunction, Request, Response } from 'express';
import { CACHE_CONTROL } from '../utils/cacheControl.js';

const SECRETS = ['token', 'reset'];

export default function linkToken(req: Request, res: Response, next: NextFunction) {
	const [path, search = ''] = req.url.split('?');
	const query = new URLSearchParams(search);
	const found = SECRETS.filter((name) => query.has(name));
	if (!found.length) return next();
	for (const name of found) {
		query.delete(name);
		delete req.query?.[name];
	}
	const rest = query.toString();
	req.url = req.originalUrl = rest ? `${path}?${rest}` : path;
	res.set({ 'Cache-Control': CACHE_CONTROL.PRIVATE_PAGE, 'Referrer-Policy': 'no-referrer' });
	next();
}
