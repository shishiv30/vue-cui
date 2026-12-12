// @ts-nocheck
import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE = 'geo_admin';

const digest = (text: string) => createHmac('sha256', 'geo-canvas-admin').update(text).digest();

/** Compare two strings in constant time (hashes first so lengths match). */
export function safeEqual(a: string, b: string) {
	return timingSafeEqual(digest(String(a)), digest(String(b)));
}

export const adminEnabled = () => !!process.env.ADMIN_TOKEN;

/** Cookie value: an HMAC of the token, never the token itself. */
export const cookieValue = () => digest(process.env.ADMIN_TOKEN || '').toString('hex');

export function readCookie(header: string | undefined, name = COOKIE) {
	for (const part of String(header || '').split(';')) {
		const i = part.indexOf('=');
		if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
	}
	return '';
}

export function isAdmin(cookieHeader: string | undefined) {
	if (!adminEnabled()) return false;
	const v = readCookie(cookieHeader);
	return !!v && safeEqual(v, cookieValue());
}
