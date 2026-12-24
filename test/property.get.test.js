/**
 * Contract test for property config get() return shape (no SOA when prId absent).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import propertyConfig from '../server/controllers/property.js';
import propertySitemap from '../server/controllers/propertySitemap.js';
import { mapPropertyDetailToArticle } from '../helpers/article.js';
import { toListing } from '../server/soa/listing/map.js';

try {
	process.loadEnvFile('.env.local');
} catch {}
const PHOTO_HOST = process.env.TEST_PHOTO_HOST || 'https://photos.example.com';

const DETAIL_COMP_KEYS = [
	'metadata',
	'title',
	'attrs',
	'album',
	'paragraph',
	'record',
	'openHouses',
	'timeline',
];

const soaPureListing = {
	address: {
		addressInfo: '101 Mel St',
		city: 'Winters',
		county: 'Runnels County',
		state: 'TX',
		zipCode: '79567',
	},
	bathroomsTotal: 1,
	bedrooms: 3,
	currentOpenHouses: [],
	id: '37ac59e7-2172-4e13-9676-46de3875152e',
	mlsPublicRecordAssociation: { id: '45a6f0ff-21ec-45f6-8a35-69de1bc9368d' },
	listPrice: 135000,
	listingStatus: { displayName: 'Active', name: 'ACTIVE' },
	listingUrl: 'winters-tx/101-mel-st-winters-tx-79567/pid_dh5p9ng4nh/',
	photos: [{ url: `${PHOTO_HOST}/p/402/21259416_0_ZjJZN2.webp` }],
	sqftTotal: 1246,
	yearBuilt: 1958,
};

describe('property.get', () => {
	test('returns page model keys without prId (detail null)', async () => {
		const model = await propertyConfig.get({ geo: undefined, prId: undefined });

		assert.equal(model.data.detail, null);
		assert.ok(model.seo && typeof model.seo.title === 'string');
		assert.equal(model.seo.h1, model.seo.title);
		assert.ok(Array.isArray(model.data.articles));
		assert.ok(model.data.header);
		assert.ok(model.data.footer);
		assert.ok(model.metadata.welcomeImage);
		assert.equal(typeof model.data.articleTotalCount, 'number');
	});

	test('sitemap get returns uiData', async () => {
		const model = await propertySitemap.get();
		assert.equal(typeof model.seo.title, 'string');
		assert.ok(model.metadata.appHost);
		assert.ok(Array.isArray(model.data.links));
		assert.ok(model.data.header);
		assert.ok(model.data.footer);
	});

	test('mapPropertyDetailToArticle keys align with Detail.vue sections', () => {
		const detail = mapPropertyDetailToArticle(toListing(soaPureListing), []);
		assert.ok(detail);

		for (const key of DETAIL_COMP_KEYS) {
			assert.ok(key in detail, `detail missing key: ${key}`);
		}
	});
});

describe('property.get detail by propertyId', () => {
	test('primary listing and history both by propertyId, in parallel', async () => {
		const { default: config } = await import('../server/soa/config.js');
		const savedDomain = config.propertyApiDomain;
		const realFetch = global.fetch;
		config.propertyApiDomain = 'https://property.example.com';
		const calls = [];
		global.fetch = async (url) => {
			const path = new URL(String(url)).pathname;
			calls.push(path);
			if (path === '/properties/P1/primary-listing') {
				return new Response(
					JSON.stringify({ ...soaPureListing, id: 'L1', mlsPublicRecordAssociation: { id: 'P1' } }),
				);
			}
			if (path === '/properties/P1/histories') {
				return new Response('[]');
			}
			return new Response('{"status":404}', { status: 404 });
		};
		try {
			const model = await propertyConfig.get({ geo: undefined, prId: 'P1' });
			assert.deepEqual(calls.sort(), [
				'/properties/P1/histories',
				'/properties/P1/primary-listing',
			]);
			assert.equal(model.data.detail.metadata.propertyId, 'P1');
		} finally {
			global.fetch = realFetch;
			config.propertyApiDomain = savedDomain;
		}
	});
});

describe('property.get POI pin', () => {
	test('?poi[]= pin has name and full address', async () => {
		// No geo and no map box: no listing search, only the pin.
		const model = await propertyConfig.get({ poiId: 'curated:lower:2' });
		const poi = model.data.poi;
		assert.equal(poi?.name, 'Lower - Austin office');
		assert.equal(poi?.address, '1801 E 6th St, Austin, TX 78701');
		assert.equal(poi?.type, 'poi');
	});
});

describe('poi address data', () => {
	test('client anchor pack leaves the street address out (download size)', async () => {
		const { POI_COLUMNS, POI_PACK_COLUMNS } = await import('../helpers/poiSync.ts');
		assert.ok(POI_COLUMNS.includes('address'));
		assert.ok(!POI_PACK_COLUMNS.includes('address'));
	});
});
