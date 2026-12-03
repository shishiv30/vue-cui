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
		assert.match(rendered.html, /aria-label="Listing"/);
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
		const { mapMarket } = await vite.ssrLoadModule('/helpers/market.ts');
		const market = mapMarket(
			{
				dailyCityStatisticsList: [
					{
						monthYear: '2026/11',
						allTypeMedianListPrice: 400000,
						allTypeMedianPricePerSqftHouse: 250,
						allTypeMedianDom: 40,
						allTypeTotalInventory: 1200,
					},
				],
			},
			{ city: 'Austin' },
			'/property/tx/austin',
		);
		const state = {
			kind: 'search',
			market,
			nearby: [
				{
					title: 'Nearby cities',
					links: [{ href: '/property/tx/round-rock', text: 'Round Rock' }],
				},
			],
			moreUrl: '/api/property/search/tx/austin/more',
		};
		const mod = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const rendered = await mod.render('/property/tx/austin', state);
		assert.match(rendered.html, /<h2[^>]*>Austin real estate market<\/h2>/);
		assert.match(rendered.html, /\$400,000/);
		assert.match(rendered.html, /href="\/property\/tx\/austin\?price=_300000"/);
		assert.match(rendered.html, /<summary[^>]*>How much does a home cost in Austin\?<\/summary>/);
		assert.match(
			rendered.html,
			/<a class="link" href="\/property\/tx\/round-rock">Round Rock<\/a>/,
		);
		// DS-15: the schools section is in the HTML with its skeleton, filled after mount.
		assert.match(rendered.html, /<section class="loading section more schools">/);
		assert.match(rendered.html, /<div class="skeleton"><\/div>/);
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
			/<a class="btn" href="\/property\/tx\/austin\/@30\.3000,-97\.8000">\s*Map\s*<\/a>/,
		);
		const map = await mod.render('/property/tx/austin/@30.3000,-97.8000', state);
		assert.match(map.html, /page-property view-map/);
		assert.match(map.html, /class="map result-map"/);
		assert.match(map.html, /<a class="btn" href="\/property\/tx\/austin">\s*List\s*<\/a>/);
		// Open listing: Map/List swaps in place (a button, no navigation).
		const listing = await mod.render('/property/tx/austin/detail_P1', state);
		assert.match(listing.html, /<button class="btn" type="button">\s*Map\s*<\/button>/);
		assert.doesNotMatch(listing.html, /<a class="btn" href="[^"]*@/);
		// State search: the map URL has no slug (`/property/<state>/@lat,lng`).
		const stateList = await mod.render('/property/tx', state);
		assert.match(
			stateList.html,
			/<a class="btn" href="\/property\/tx\/@30\.3000,-97\.8000">\s*Map\s*<\/a>/,
		);
		const stateMap = await mod.render('/property/tx/@30.3000,-97.8000', state);
		assert.match(stateMap.html, /page-property view-map/);
		assert.match(stateMap.html, /<a class="btn" href="\/property\/tx">\s*List\s*<\/a>/);
		const { getGeoByPath } = await vite.ssrLoadModule('/helpers/geo.ts');
		assert.deepEqual(getGeoByPath('tx/@30.3,-97.8'), {
			state: 'TX',
			type: getGeoByPath('tx').type,
		});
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
