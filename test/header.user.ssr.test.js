import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const PAGES = [
	'/',
	'/property',
	'/property/tx',
	'/property/trends/tx/austin',
	'/document',
	'/about/geosearch',
	'/workflow/sale',
];
const CIRCLE = /class="header-user-circle"[^>]*>(<!--[^>]*-->)*Z</;
const LABEL = /aria-label="Account menu for Zedfirst"/;
const PROFILE = /<a href="\/account"[^>]*>Profile</;
const LOG_OUT = /<button[^>]*>Log out</;
/** From the drawer's user item to the end of the menu list, before the circle. */
const userItem = (html) =>
	html.match(/<li class="[^"]*header-menu-user[\s\S]*?(?=class="header-user[ "])/)?.[0] ?? '';

test('the SSR header shows the signed-in user menu on every page, and none when signed out', async () => {
	const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		for (const url of PAGES) {
			const signedIn = await render(url, { user: { firstName: 'Zedfirst' } });
			for (const expected of [LABEL, CIRCLE, PROFILE, LOG_OUT]) {
				assert.match(signedIn.html, expected, url);
			}
			// the phone drawer lists the user too
			for (const expected of [/>Zedfirst</, PROFILE, LOG_OUT]) {
				assert.match(userItem(signedIn.html), expected, url);
			}
			// the browser hydrates from the same user
			assert.deepEqual(signedIn.state.user, { firstName: 'Zedfirst' }, url);
			const signedOut = await render(url);
			for (const gone of [/header-user/, /header-menu-user/, PROFILE, LOG_OUT]) {
				assert.doesNotMatch(signedOut.html, gone, url);
			}
			assert.match(signedOut.html, /<header/, url);
		}
	} finally {
		await vite.close();
	}
});
