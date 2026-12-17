import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

test('vue ssr property sitemap renders groups heading', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const rendered = await mod.render('/property/sitemap');
		assert.match(rendered.html, /<h1 class="f3 text-bold text-center">Property<\/h1>/);
		assert.equal(rendered.state.marker, 'vue-property');
	} finally {
		await vite.close();
	}
});

test('vue ssr property search renders listing page', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const rendered = await mod.render('/property/tx');
		assert.match(rendered.html, /page-property/);
		assert.match(rendered.html, /class="result-list"/);
	} finally {
		await vite.close();
	}
});

test('vue ssr search renders market and nearby sections (DS-14)', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const state = {
			kind: 'search',
			nearby: [
				{
					title: 'Nearby cities',
					links: [{ href: '/property/tx/round-rock', text: 'Round Rock' }],
				},
			],
			geoPath: 'tx/austin',
			geo: { state: 'TX', city: 'austin', type: 'city' },
		};
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const rendered = await mod.render('/property/tx/austin', state);
		assert.match(
			rendered.html,
			/<a class="link" href="\/property\/tx\/round-rock">Round Rock<\/a>/,
		);
		// Market and schools are lazy: skeletons in the HTML, data only once scrolled into view.
		assert.match(rendered.html, /<section class="geo-section grid grid-xs-1 loading geo-market">/);
		assert.match(rendered.html, /<section class="geo-section grid grid-xs-1 loading geo-schools">/);
		assert.doesNotMatch(rendered.html, /real estate market<\/h2>/);
	} finally {
		await vite.close();
	}
});

test('vue ssr search map toggle and map view (DS-18)', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const { mapAddressToGeo } = await vite.ssrLoadModule('/helpers/geo.ts');
		const geo = mapAddressToGeo({
			state: 'TX',
			city: 'Austin',
			zipCode: '78701',
			addressInfo: '1 Main St',
			latitude: 30.3,
			longitude: -97.7,
		});
		assert.equal(geo.lat, 30.3);
		assert.equal(geo.lng, -97.7);
		assert.equal(mapAddressToGeo({ state: 'TX', city: 'Austin' }).lat, undefined);
		const article = (id, lat, lng, price) => ({
			id,
			title: `${id} Main St`,
			path: '/property/tx/austin/',
			pin: { lat, lng, price },
		});
		const state = {
			kind: 'search',
			heading: 'Homes for sale in Austin, TX',
			geoPath: 'tx/austin',
			articles: [article('P1', 30.2, -97.7, 450000), article('P2', 30.4, -97.9, 1200000)],
		};
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const list = await mod.render('/property/tx/austin', state);
		// One h1 per page: the search heading.
		assert.equal(list.html.match(/<h1/g)?.length, 1);
		assert.match(
			list.html,
			/<div class="result-title"><h1 class="f4 text-bold">\s*Homes for sale in Austin, TX\s*<\/h1>/,
		);
		assert.match(
			list.html,
			/<a class="btn small property-switch" href="\/property\/tx\/austin\?ne=30\.4200,-97\.6800&amp;sw=30\.1800,-97\.9200&amp;zoom=12"><i class="icon-map" aria-hidden="true"><\/i>\s*Map\s*<\/a>/,
		);
		const map = await mod.render(
			'/property/tx/austin?ne=30.4200,-97.6800&sw=30.1800,-97.9200&zoom=12',
			state,
		);
		assert.match(map.html, /page-property result-list view-map/);
		assert.match(map.html, /class="map result-map"/);
		// Map view: no List button (the X closes the map), Ask only.
		assert.doesNotMatch(map.html, /property-switch[^>]*>\s*<i class="icon-list"/);
		assert.match(map.html, /property-switch[^>]*><i class="icon-comment"/);
		// Open listing: Map + Ask move into the detail title; the result title has no switch.
		const listing = await mod.render('/property/tx/austin/detail_P1', state);
		assert.doesNotMatch(listing.html, /<a class="btn small property-switch" href="[^"]*ne=/);
		// A listing url with a map box opens with the map beside it.
		const listingMap = await mod.render(
			'/property/detail_P1/sold?ne=30.4200,-97.6800&sw=30.1800,-97.9200&zoom=12',
			state,
		);
		assert.match(listingMap.html, /view-map/);
		// The boundary toggle needs the boundary box from the map: client only, none in SSR.
		assert.doesNotMatch(map.html, /boundary-toggle/);
		const { shortMoney } = await vite.ssrLoadModule('/helpers/market.ts');
		assert.equal(shortMoney(450000), '$450K');
		assert.equal(shortMoney(1200000), '$1.2M');
	} finally {
		await vite.close();
	}
});

test('vue ssr home renders the home page state', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const { loadHomePageState } = await vite.ssrLoadModule('/server/utils/propertyPageState.ts');
		const { state } = await loadHomePageState({ path: '/', query: {} });
		assert.equal(state.kind, 'home');
		assert.deepEqual(
			state.groups.map((group) => group.title),
			['Popular cities', 'Homes by state'],
		);
		assert.ok(state.groups[1].links.length > 0);
		assert.equal(state.uiData.data.kind, 'home');
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const rendered = await mod.render('/', state);
		assert.match(rendered.html, /<h1[^>]*>Find your next home<\/h1>/);
		assert.match(rendered.html, /href="[^"]*\/property\/tx"/);
		assert.match(rendered.html, /href="[^"]*\/property\/tx\/austin"/);
		assert.match(rendered.html, /placeholder="Search by city"/);
		assert.equal(rendered.html.match(/<h1/g).length, 1);
		assert.match(rendered.html, /<footer class="footer">/);
		assert.doesNotMatch(rendered.html, /data-document-marker/);
	} finally {
		await vite.close();
	}
});

test('vue ssr document renders the document marker', async () => {
	const vite = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
	});
	try {
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const rendered = await mod.render('/document');
		assert.match(rendered.html, /data-document-marker="vue-document"/);
		assert.match(rendered.html, /id="welcome"/);
	} finally {
		await vite.close();
	}
});
