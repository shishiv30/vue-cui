/** The header search box in server HTML: geo text, and the save button on filterable searches. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

test('SSR: header search shows the page geo and "Save search"', async () => {
	const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const header = async (url, state) =>
			(await render(url, state)).html.match(/<header[\s\S]*?<\/header>/)[0];
		const geo = { type: 'city', city: 'austin', state: 'TX' };

		const filters = [{ type: 'single', id: 'beds', label: 'Beds', options: [] }];
		const search = await header('/property/tx/austin', { geo, filters });
		assert.match(search, /<input[^>]* value="Austin, TX"/);
		assert.match(search, /aria-label="Save search" aria-pressed="false"/);
		// Bookmark left of the box, search icon right of it.
		assert.match(search, /class="left input gray right"[\s\S]*Save search[\s\S]*<input[\s\S]*Do Search/);

		// A map-area search has no geo: an empty box, and still "Save search".
		const roam = await header('/property/search', { geo: null, filters });
		assert.doesNotMatch(roam, /value="/);
		assert.match(roam, /aria-label="Save search"/);

		const trends = await header('/property/trends/tx/austin', { geo });
		assert.match(trends, /value="Austin, TX"/);
		assert.match(trends, /Do Search/);

		for (const [url, state] of [
			['/property', { geo, filters }],
			['/property/search', { geo: null, filters: [] }],
		]) {
			const plain = await header(url, state);
			assert.doesNotMatch(plain, /value="|Save search/, url);
			assert.match(plain, /Do Search/, url);
		}
	} finally {
		await vite.close();
	}
});
