/**
 * A page opened from an email link has a one-time `?token=` (sign in), `?reset=` (new password)
 * or `?active=` (activation). Only the browser needs it, so the page is answered once with a
 * redirect that moves it (and `returnUrl`) into the `#hash`: browsers keep a hash across later
 * redirects and never send it to a server. On the user service's mail link paths, `?token=`
 * is renamed and the redirect goes to `/`. Mount before every other middleware that reads urls.
 */
import type { NextFunction, Request, Response } from 'express';
import { CACHE_CONTROL } from '../utils/cacheControl.js';

const SECRETS = ['token', 'reset', 'active'];
const MOVED = [...SECRETS, 'returnUrl'];
const MAIL_PATHS = new Map([
	['/activate_account', 'active'],
	['/set_password', 'reset'],
]);

export default function linkToken(req: Request, res: Response, next: NextFunction) {
	const [path, search = ''] = req.url.split('?');
	const query = new URLSearchParams(search);
	if (/^\/api(\/|$)/i.test(path) || !SECRETS.some((name) => query.has(name))) return next();
	const mailName = query.has('token') ? MAIL_PATHS.get(path.replace(/\/$/, '')) : undefined;
	if (mailName) {
		query.set(mailName, query.get('token')!);
		query.delete('token');
	}
	const hash = new URLSearchParams();
	for (const name of MOVED) {
		if (query.has(name)) hash.set(name, query.get(name)!);
		query.delete(name);
	}
	// One leading slash: `//host` or `/\host` would leave this site.
	const local = mailName ? '/' : `/${path.replace(/^([a-z]+:\/\/[^/]*)?[/\\]*/i, '')}`;
	const rest = query.toString();
	res.set({ 'Cache-Control': CACHE_CONTROL.PRIVATE_PAGE, 'Referrer-Policy': 'no-referrer' });
	res.redirect(302, `${local}${rest ? `?${rest}` : ''}#${hash}`);
}
