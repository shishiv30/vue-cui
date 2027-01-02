/** The header menu in server HTML: order, submenus, and when "Geo Trends" shows. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const STORYBOOK = 'https://shishiv30.github.io/vue-cui/';
const austin = (type, extra = {}) => ({ type, state: 'TX', city: 'Austin', ...extra });

/** `[text, href]` of every header menu entry, in document order (a submenu follows its item). */
function menuOf(html) {
	const nav = html.match(/<ul class="header-menu-list">[\s\S]*?<\/nav>/)[0];
	return [...nav.matchAll(/<(a|button)([^>]*)>([^<]+)<\/\1>/g)].map(([, , attrs, text]) => [
		text,
		attrs.match(/href="([^"]*)"/)?.[1] ?? '',
	]);
}

test('SSR: header menu order, submenus and the Geo Trends item', async () => {
	const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const menu = async (url, state) => {
			const { html } = await render(url, state);
			assert.match(html, /header-menu-list/, url);
			return menuOf(html);
		};
		const rest = [
			['Document', '/document'],
			['Geo Demo', '/geo'],
			['Geo Search', '/about/geosearch'],
			['Storybook', STORYBOOK],
			['Layout Demo', '/layout'],
			['Sign In', ''],
		];
		const plain = [['Home', '/'], ['Property', '/property'], ...rest];
		const trends = (path) => [
			['Home', '/'],
			['Property', '/property'],
			['Geo Trends', `/property/trends/${path}`],
			...rest,
		];

		assert.deepEqual(await menu('/'), plain);
		const cases = [
			['/property/tx/austin', austin('city'), 'tx/austin'],
			['/property/tx/78701', austin('zipcode', { zipcode: '78701' }), 'tx/78701'],
			[
				'/property/tx/austin/downtown_neighborhood',
				austin('neighborhood', { neighborhood: 'Downtown' }),
				'tx/austin/downtown_neighborhood',
			],
			['/property/detail_p1', austin('address', { address: '1 Test St' }), 'tx/austin'],
			['/property/tx/austin/1_school', austin('school', { schoolId: '1' }), 'tx/austin'],
			['/property/trends/tx/austin', austin('city'), 'tx/austin'],
		];
		for (const [url, geo, path] of cases) {
			assert.deepEqual(await menu(url, { geo }), trends(path), url);
		}

		assert.deepEqual(await menu('/property/tx', { geo: { type: 'state', state: 'TX' } }), plain);
		const county = { type: 'county', state: 'TX', county: 'Travis County' };
		assert.deepEqual(await menu('/property/tx/travis_county', { geo: county }), plain);
		// A page that loads no geo ignores one left in the state.
		for (const url of ['/document', '/about/geosearch', '/account', '/property']) {
			assert.deepEqual(await menu(url, { geo: austin('city') }), plain, url);
		}

		const signedIn = await menu('/', { user: { firstName: 'Zed' } });
		assert.ok(!signedIn.some(([text]) => text === 'Sign In'));
	} finally {
		await vite.close();
	}
});
