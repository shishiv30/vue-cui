/** The dialog and the forms in server HTML: closed, empty, and the same state in the browser. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

test('SSR: the dialog is closed, the lead form is stable, the account page has no private data', async () => {
	const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const home = await render('/');
		assert.match(home.html, /<dialog[^>]*class="dialog sign-in/);
		assert.doesNotMatch(home.html, /<dialog[^>]*\sopen[\s=>]/);
		assert.doesNotMatch(home.html, /type="password"/);
		// Closed, it is on its first step: the email and one "Next".
		assert.match(home.html, /class="dialog sign-in sign-in-email"/);
		assert.match(home.html, /Sign in or create an account/);
		assert.doesNotMatch(home.html, /type="radio"/);
		assert.match(home.html, /<button[^>]*class="header-action"[^>]*>Sign in</);

		const state = {
			detail: { title: '1 Test St', metadata: { propertyId: 'p1' } },
		};
		const listing = await render('/property/detail_p1', structuredClone(state));
		assert.match(listing.html, /class="lead-form/);
		assert.match(listing.html, /autocomplete="tel"/);
		// The same input renders the same markup: nothing random or client-only in it.
		const again = await render('/property/detail_p1', structuredClone(state));
		assert.equal(again.html, listing.html);
		assert.equal('leads' in listing.state, false);

		const out = await render('/account');
		assert.match(out.html, /Sign in to see your account/);
		const signedIn = await render('/account', { user: { firstName: 'Zed' } });
		assert.match(signedIn.html, /Saved searches/);
		assert.match(signedIn.html, /href="\/account"/);
	} finally {
		await vite.close();
	}
});
