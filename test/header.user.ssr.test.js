import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const PAGES = [
	'/',
	'/property',
	'/property/tx',
	'/property/trends/tx/austin',
	'/document',
	'/workflow/sale',
];
const NAME = /<span class="header-user">Zedfirst<\/span>/;

test('the SSR header shows the signed-in first name on every page, and nothing when signed out', async () => {
	const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		for (const url of PAGES) {
			const signedIn = await render(url, { user: { firstName: 'Zedfirst' } });
			assert.match(signedIn.html, NAME, url);
			// the browser hydrates from the same user
			assert.deepEqual(signedIn.state.user, { firstName: 'Zedfirst' }, url);
			const signedOut = await render(url);
			assert.doesNotMatch(signedOut.html, /header-user/, url);
			assert.match(signedOut.html, /<header/, url);
		}
	} finally {
		await vite.close();
	}
});
