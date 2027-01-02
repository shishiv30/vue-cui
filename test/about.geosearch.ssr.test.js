/** The geo search presentation page in server HTML. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';

test('vue ssr /about/geosearch renders the presentation slides', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const { html } = await render('/about/geosearch');
		assert.match(html, /data-geo-about="slides"/);
		assert.match(html, /Place search on your device/);
		assert.match(html, /closed-vocabulary NLU/);
		assert.match(html, /class="geo-vis geo-vis-trio geo-vis-title"/);
		assert.equal([...html.matchAll(/class="geo-vis /g)].length, 17);
		// Subtitles carry no slide numbers.
		assert.doesNotMatch(html, /geo-slide-kicker">\s*\d/);
		// Pictures carry their own description; readable ones are plain HTML.
		assert.match(html, /class="geo-trio-item said"[^>]*>3 bed homes in austin under 500k</);
		assert.match(html, /aria-label="Input becomes keywords/);
		assert.match(html, /aria-label="Three columns: you, your browser/);
		assert.match(html, /states you have not downloaded still need the network/);
		assert.match(html, /Is this ChatGPT for homes\?/);
		assert.equal([...html.matchAll(/Is this ChatGPT for homes\?/g)].length, 1);
		// Every code name shown on a slide exists in the source.
		const { GEO_SEARCH_SLIDES } = await vite.ssrLoadModule('/client/src/pages/geoSearchAbout.ts');
		const names = GEO_SEARCH_SLIDES.flatMap((slide) => slide.functions || []);
		assert.ok(names.length);
		const source = ['client/src/utils', 'client/src/components', 'helpers']
			.flatMap((dir) =>
				readdirSync(dir, { recursive: true })
					.filter((file) => /\.(ts|js|vue)$/.test(file))
					.map((file) => readFileSync(`${dir}/${file}`, 'utf8')),
			)
			.join('\n');
		for (const name of names) {
			assert.match(source, new RegExp(`(function|const) ${name}\\b`), name);
		}
		assert.match(html, /<code[^>]*>extractQuery\(\)<\/code>/);
		assert.match(html, /href="\/about\/geosearch"/);
		assert.match(html, /href="\/geo"/);
		assert.equal([...html.matchAll(/aria-roledescription="slide"/g)].length, 17);
	} finally {
		await vite.close();
	}
});
