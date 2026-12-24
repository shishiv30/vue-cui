/**
 * A page opened from an email link has a one-time `?token=` (sign in), `?reset=` (new password)
 * or `?active=` (activation). Only the browser needs it, so it is cut off the request before
 * anything can log, keep or render it, and the page is private and sends no referrer. Mount
 * before every other middleware that reads urls.
 */
import type { NextFunction, Request, Response } from 'express';
import { CACHE_CONTROL } from '../utils/cacheControl.js';

const SECRETS = ['token', 'reset', 'active'];

/** For a redirect of the server: the browser must not lose what was cut off. */
export function withLinkQuery(res: Response, url: string) {
	const cut = res.locals.linkQuery;
	return cut ? `${url}${url.includes('?') ? '&' : '?'}${cut}` : url;
}

export default function linkToken(req: Request, res: Response, next: NextFunction) {
	const [path, search = ''] = req.url.split('?');
	const query = new URLSearchParams(search);
	const found = SECRETS.filter((name) => query.has(name));
	if (!found.length) return next();
	res.locals.linkQuery = new URLSearchParams(
		found.map((name) => [name, query.get(name)!]),
	).toString();
	for (const name of found) {
		query.delete(name);
		delete req.query?.[name];
	}
	const rest = query.toString();
	req.url = req.originalUrl = rest ? `${path}?${rest}` : path;
	res.set({ 'Cache-Control': CACHE_CONTROL.PRIVATE_PAGE, 'Referrer-Policy': 'no-referrer' });
	next();
}
