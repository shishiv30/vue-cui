// @ts-nocheck
import express from 'express';
const router = express.Router();
import BaseController from '../controllers/index.js';
import propertyConfig from '../controllers/property.js';
import {
	getHomesSection,
	getMarketSection,
	getPlacesSection,
	getSchoolsSection,
} from '../controllers/geoSections.js';
import { parseMapCoords } from '../../helpers/url.js';
import { getStatesForSitemap } from '../../helpers/geo.js';
import {
	buildGeoPacks,
	buildGeoIndex,
	unpackGeoRows,
	nearestGeo,
	GEO_PACK_FORMAT,
	type GeoIndex,
} from '../../helpers/geoQuery.js';
import { getGeoData } from '../../data/index.js';
import { CsvTable, readCell } from '../../helpers/geoSync.js';
import { SCHOOL_COLUMNS, SCHOOL_PACK_FORMAT } from '../../helpers/schoolSync.js';
import { POI_COLUMNS, POI_PACK_FORMAT } from '../../helpers/poiSync.js';
import { POI_CATEGORIES, POI_CATEGORY_BY_KEY } from '../../helpers/poiCategories.js';
import { getNearbyPlaces } from './api.soa.poi.js';
import { createHash } from 'crypto';
import fs from 'fs/promises';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import {
	loadHomePageState,
	loadPropertySitemapPageState,
	loadPropertyTrendsPageState,
} from '../utils/propertyPageState.js';
import { logStep } from '../controllers/realestate.js';
import { getGeoBoundary } from './api.soa.boundary.js';

/**
 * @swagger
 * /geo:
 *   get:
 *     summary: Search geo information
 *     description: Search geo information by text and type.
 *     parameters:
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [state, city, county, zipcode, neighborhood]
 *         examples:
 *           type:
 *             summary: Type of geo information
 *             value: city
 *             description: Type of geo information
 *         description: Type of geo information
 *       - in: query
 *         name: text
 *         schema:
 *           type: string
 *         examples:
 *           text:
 *             summary: Search text
 *             value: round rock
 *             description: Search text for the geo information
 *         description: Search text
 *       - in: query
 *         name: size
 *         schema:
 *           type: integer
 *           default: 10
 *         examples:
 *           size:
 *             summary: Number of results
 *             value: 10
 *             description: Number of results
 *         description: Number of results
 *     responses:
 *       200:
 *         description: A list of geo information
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 code:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       type:
 *                         type: string
 *                         example: city
 *                       city:
 *                         type: string
 *                         example: Dallas
 *                       path:
 *                         type: string
 *                         example: tx/dallas
 *                       county:
 *                         type: string
 *                         example: Dallas
 *                       state:
 *                         type: string
 *                         example: TX
 *                       lat:
 *                         type: string
 *                         example: 32.7935
 *                       lng:
 *                         type: string
 *                         example: -96.7667
 *                       population:
 *                         type: string
 *                         example: 5830932
 *                 cost:
 *                   type: integer
 *                   example: 58
 *     tags:
 *       - Geo
 */
/** All states as links, cached by the browser (client/src/utils/clientData.ts). */
router.get('/geo/states', (_req, res) => {
	res.json({ states: getStatesForSitemap('/property') });
});

/** Encoded boundary rings for a key from `getBoundaryKey`; loaded by the search map when shown. */
router.get('/geo-boundary/:key', async (req, res) => {
	const rings = await getGeoBoundary(req.params.key);
	res.set('Cache-Control', rings ? 'public, max-age=604800' : 'no-store');
	res.status(rings ? 200 : 404).json(rings ?? []);
});

/** Client geo cache (docs/geo-data.md): per-state pack versions, then one pack per state. */
// Built once from the loaded geo data: each state's pack as a ready-to-send JSON string.
let geoPacks: { manifest: string; packs: Record<string, string> } | null = null;
function getGeoPacks() {
	if (geoPacks) return geoPacks;
	const data = getGeoData();
	if (!data) return null;
	const states: Record<string, string> = {};
	const packs: Record<string, string> = {};
	for (const [state, rows] of Object.entries(buildGeoPacks(data))) {
		// The format is in the hash, so a new format is a new URL (never an old cached body).
		const version = createHash('md5')
			.update(`${GEO_PACK_FORMAT}:${JSON.stringify(rows)}`)
			.digest('hex')
			.slice(0, 12);
		states[state] = version;
		packs[state] = JSON.stringify({ format: GEO_PACK_FORMAT, state, version, rows });
	}
	// Geo paths with a detail record (data/geo-profile/<path>.json): the client marks them clickable.
	const profiles = listGeoProfiles();
	geoPacks = { manifest: JSON.stringify({ format: GEO_PACK_FORMAT, states, profiles }), packs };
	return geoPacks;
}

function listGeoProfiles(): string[] {
	try {
		return readdirSync(path.join(process.cwd(), 'data/geo-profile'), { recursive: true })
			.map(String)
			.filter((file) => file.endsWith('.json'))
			.map((file) => file.slice(0, -5).split(path.sep).join('/'));
	} catch {
		return [];
	}
}

router.get('/geo/manifest', (_req, res) => {
	const cache = getGeoPacks();
	if (!cache) return res.status(503).json({ error: 'geo data not loaded' });
	res.set('Cache-Control', 'no-cache');
	res.type('json').send(cache.manifest);
});

/**
 * Nearest geos to a point (`/api/geo/nearest?lat&lng`): `{ state, city, county, zipcode, neighborhood }`
 * as geo items. For "use my location" before the client geo cache is synced. 404 off the map.
 * The point is not logged.
 */
let geoIndex: GeoIndex | null = null;
function getGeoIndex() {
	const data = getGeoData();
	if (!data) return null;
	geoIndex ||= buildGeoIndex(
		Object.entries(buildGeoPacks(data)).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
	return geoIndex;
}

router.get('/geo/nearest', (req, res) => {
	const index = getGeoIndex();
	if (!index) return res.status(503).json({ error: 'geo data not loaded' });
	const near = nearestGeo(index, Number(req.query.lat), Number(req.query.lng));
	if (!near) return res.status(404).json({ error: 'no geo near this point' });
	res.set('Cache-Control', 'private, max-age=3600');
	res.json(near);
});

router.get('/geo/pack/:state', (req, res) => {
	const cache = getGeoPacks();
	const state = String(req.params.state).toUpperCase();
	const pack = cache?.packs[state];
	if (!pack) return res.status(404).json({ error: 'unknown state' });
	res.set('Cache-Control', 'public, max-age=86400');
	res.type('json').send(pack);
});

/**
 * Client caches by state (docs/api/school.md, docs/api/poi.md): a manifest of per-state versions,
 * then one pack per state. Versions hash the raw data/<dir>/<st>.csv text (written by the sync
 * scripts); a pack is built on its first request. Restart to pick up a new sync.
 */
const packManifests = new Map<string, () => { states: Record<string, string> }>();

/** Version of a state's pack (`school`, `poi`), '' when not synced: for SSR prefetch links. */
export function packVersion(label: string, state: string) {
	const states = packManifests.get(label)?.().states || {};
	return Object.hasOwn(states, state) ? states[state] : '';
}

function csvPacks(dir: string, format: number, columns: readonly string[], label: string) {
	const root = path.join(process.cwd(), dir);
	let manifest: { text: string; states: Record<string, string> } | null = null;
	const packs = new Map<string, string>();
	const getManifest = () => {
		if (manifest) return manifest;
		const states: Record<string, string> = {};
		let files: string[] = [];
		try {
			files = readdirSync(root).filter((f) => /^[a-z]{2}\.csv$/.test(f));
		} catch {
			// not synced yet
		}
		for (const file of files) {
			states[file.slice(0, 2).toUpperCase()] = createHash('md5')
				.update(`${format}:`)
				.update(readFileSync(path.join(root, file)))
				.digest('hex')
				.slice(0, 12);
		}
		manifest = { text: JSON.stringify({ format, states }), states };
		logStep(`${label}.manifest`, { states: files.length });
		return manifest;
	};
	const getPack = (state: string) => {
		const version = Object.hasOwn(getManifest().states, state) ? getManifest().states[state] : '';
		if (!version) return null;
		let pack = packs.get(state);
		if (!pack) {
			const table = new CsvTable(
				readFileSync(path.join(root, `${state.toLowerCase()}.csv`), 'utf8'),
			);
			const rows = table.rows.map((r) => columns.map((c) => readCell(table.get(r, c))));
			pack = JSON.stringify({ format, state, version, rows });
			packs.set(state, pack);
		}
		return pack;
	};
	packManifests.set(label, getManifest);
	router.get(`/${label}/manifest`, (_req, res) => {
		res.set('Cache-Control', 'no-cache');
		res.type('json').send(getManifest().text);
	});
	router.get(`/${label}/pack/:state`, (req, res) => {
		const pack = getPack(String(req.params.state).toUpperCase());
		if (!pack) return res.status(404).json({ error: `no ${label} data for state` });
		res.set('Cache-Control', 'public, max-age=86400');
		res.type('json').send(pack);
	});
}

csvPacks('data/schools', SCHOOL_PACK_FORMAT, SCHOOL_COLUMNS, 'school');
csvPacks('data/poi', POI_PACK_FORMAT, POI_COLUMNS, 'poi');

/**
 * Places of POI categories near a point (docs/api/poi.md):
 * `/api/poi/nearby?lat=&lng=&miles=&categories=gym,park` (category keys, helpers/poiCategories.ts).
 */
/**
 * Category POIs of one city for the client cache (`/api/poi/city/tx/austin`): the nearest
 * POI_CITY_PER_TYPE of each Overture type within POI_CITY_MILES of the city center, as rows in
 * POI_COLUMNS order with `category` = our category key. Needs the local poi-service.
 */
const POI_CITY_MILES = 5;
const POI_CITY_PER_TYPE = 60;
router.get('/poi/city/:state/:city', async (req, res) => {
	const path = `${req.params.state}/${req.params.city}`.toLowerCase();
	const city = getGeoIndex()
		?.byType.get('city')
		?.find((g) => g.path === path);
	if (!city) return res.status(404).json({ error: 'unknown city' });
	const data = await getNearbyPlaces(
		city.lat,
		city.lng,
		POI_CITY_MILES,
		POI_CATEGORIES.map((c) => c.id),
		POI_CITY_PER_TYPE,
	);
	if (!data) return res.status(502).json({ error: 'poi upstream failed' });
	const key = new Map(POI_CATEGORIES.map((c) => [c.id, c.key]));
	const rows = (data.places || []).map((p) =>
		[p.id, p.name, key.get(p.categoryId), p.latitude, p.longitude, p.city, p.zipcode].map((v) =>
			String(v ?? ''),
		),
	);
	logStep('poi.city', { path, count: rows.length });
	res.set('Cache-Control', 'public, max-age=86400');
	res.json({ format: POI_PACK_FORMAT, path, rows });
});

const POI_NEARBY_MAX = 20;
router.get('/poi/nearby', async (req, res) => {
	const lat = Number(req.query.lat);
	const lng = Number(req.query.lng);
	const miles = Number(req.query.miles || 1);
	const ids = String(req.query.categories || '')
		.split(',')
		.map((key) => POI_CATEGORY_BY_KEY.get(key.trim())?.id)
		.filter((id): id is number => id !== undefined);
	if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) || !(miles > 0) || !ids.length) {
		return res.status(400).json({ error: 'bad lat, lng, miles or categories' });
	}
	const data = await getNearbyPlaces(lat, lng, miles, ids);
	if (!data) return res.status(502).json({ error: 'poi upstream failed' });
	logStep('poi.nearby', { miles, ids, count: data.places?.length || 0 });
	res.set('Cache-Control', 'public, max-age=3600');
	// Nearest first upstream; the client shows a few per place.
	res.json({ ...data, places: (data.places || []).slice(0, POI_NEARBY_MAX) });
});

/** One geo's profile by geo path (`/api/geo/profile/tx/austin`), from data/geo-profile/<path>.json. 404 when none. */
const GEO_PROFILE_DIR = path.join(process.cwd(), 'data/geo-profile');
router.get(/^\/geo\/profile\/(.+)$/, async (req, res) => {
	const geoPath = String(req.params[0]).toLowerCase();
	if (!/^[a-z]{2}(\/[a-z0-9_-]+){0,2}$/.test(geoPath)) {
		return res.status(400).json({ error: 'bad geo path' });
	}
	const text = await fs
		.readFile(path.join(GEO_PROFILE_DIR, `${geoPath}.json`), 'utf8')
		.catch(() => null);
	if (!text) return res.status(404).json({ error: 'no profile' });
	res.set('Cache-Control', 'public, max-age=86400');
	res.type('json').send(text);
});

router.get('/geo', async (req, res) => {
	//get current router is get or post or put or delete
	let controller = new BaseController(req, res, 'geo');
	let result = await controller.get();
	controller.toData(result);
});

/**
 * @swagger
 * /property/detail/{prId}:
 *   get:
 *     summary: Property detail (JSON)
 *     description: Same data as the property HTML detail page for SPA clients.
 *     parameters:
 *       - in: path
 *         name: prId
 *         required: true
 *         schema:
 *           type: string
 *           example: "45a6f0ff-21ec-45f6-8a35-69de1bc9368d"
 *         description: Property id. The page URL is /property/detail_{propertyId}
 *     responses:
 *       200:
 *         description: BaseController JSON envelope
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 code:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   type: object
 *                   description: Property page model (detail, nearbyArticleComponent, seo, etc.)
 *                 error:
 *                   type: string
 *                   nullable: true
 *                 cost:
 *                   type: integer
 *       500:
 *         description: Server error
 *     tags:
 *       - Property
 */
router.get('/property/detail/:prId', async (req, res) => {
	req.query.prId = req.params.prId;
	const controller = new BaseController(req, res, 'property');
	const result = await controller.get();
	controller.toData(result);
});

/**
 * @swagger
 * /property/search/{path}:
 *   get:
 *     summary: Property search by geo path (JSON)
 *     description: |
 *       Resolves a Pure geo path via `getGeoByPath`, searches nearby listings through SOA
 *       (`searchHouse` with the request query via `getFilterByQuery`), and returns article cards for the property SPA (`mapSOADataListToArticles`).
 *       Same listing data as the property HTML search page; path uses our geo format (not SOA slugs).
 *     parameters:
 *       - in: path
 *         name: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Geographic location path in Pure geo format
 *         examples:
 *           state:
 *             summary: State
 *             value: tx
 *           city:
 *             summary: City
 *             value: tx/round-rock
 *           county:
 *             summary: County
 *             value: tx/williamson_county
 *           zipcode:
 *             summary: Zipcode
 *             value: tx/78664
 *           neighborhood:
 *             summary: Neighborhood
 *             value: tx/round-rock/old-town_neighborhood
 *     responses:
 *       200:
 *         description: Search results as article cards plus SOA total count
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 articles:
 *                   type: array
 *                   description: Property listings mapped to the `Article` card shape
 *                   items:
 *                     type: object
 *                     properties:
 *                       metadata:
 *                         type: object
 *                         description: SOA Pure metadata from `mapSOADataToMetadata`
 *                       img:
 *                         type: string
 *                         description: First listing photo URL (preview)
 *                         example: "https://photos.example.com/p/402/21259416_0_ZjJZN2_p.webp"
 *                       imgTag:
 *                         type: string
 *                         description: Listing office name
 *                         example: "Hunter Ranch and Realty"
 *                       imgAlt:
 *                         type: string
 *                         description: Display address for image alt text
 *                         example: "101 Mel St, Winters, Runnels County, TX 79567"
 *                       title:
 *                         type: string
 *                         description: Street address only
 *                         example: "101 Mel St"
 *                       path:
 *                         type: string
 *                         description: Property SPA detail route
 *                         example: "/property/detail_45a6f0ff-21ec-45f6-8a35-69de1bc9368d"
 *                       attrs:
 *                         type: array
 *                         description: Status and price-change chips (className/text)
 *                         items:
 *                           type: object
 *                           properties:
 *                             text:
 *                               type: string
 *                               example: "Pending"
 *                             className:
 *                               type: string
 *                               example: "danger"
 *                       fields:
 *                         type: array
 *                         description: Price, beds, baths, sqft, price per sqft, year built
 *                         items:
 *                           type: object
 *                           properties:
 *                             key:
 *                               type: string
 *                               example: "Est"
 *                             value:
 *                               oneOf:
 *                                 - type: string
 *                                 - type: number
 *                               example: "$135,000"
 *                             desc:
 *                               type: string
 *                               example: "Estimate Price"
 *                 totalCount:
 *                   type: integer
 *                   description: Total listings reported by SOA for this search
 *                   example: 42
 *       400:
 *         description: Geo path could not be resolved
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Invalid geo path"
 *       500:
 *         description: Server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Internal server error"
 *     tags:
 *       - Property
 */
export async function propertySearchUi(req) {
	const payload = propertyConfig.beforeGet ? propertyConfig.beforeGet(req, req.query) : req.query;
	if (!payload?.geo && !payload?.prId && !parseMapCoords(req.query)) {
		return { status: 400, body: { error: 'Invalid geo path' } };
	}
	return { status: 200, body: await propertyConfig.get(payload) };
}

async function sendPropertySearch(req, res) {
	const result = await propertySearchUi(req);
	res.status(result.status).json(result.body);
}

/** Home page state for the client router (same as the HTML page `/`). */
router.get('/home', async (req, res) => {
	try {
		res.json((await loadHomePageState(req)).state.uiData);
	} catch (error) {
		logStep('home.error', { error: String(error) });
		res.status(500).json({ error: 'Internal server error' });
	}
});

/**
 * Page state (title, groups, breadcrumb, footer) for a sitemap path, used by the client router.
 * `/api/property/sitemap/tx/austin` returns the same state as the HTML page `/property/sitemap/tx/austin`.
 */
router.get(/^\/property\/sitemap(?:\/.*)?$/, async (req, res) => {
	try {
		const result = await loadPropertySitemapPageState(req);
		if (!result) {
			res.status(404).json({ error: 'Not found' });
			return;
		}
		if (result.action === 'redirect') {
			res.status(404).json({ error: 'Not found' });
			return;
		}
		res.json(result.state.uiData);
	} catch (error) {
		console.error('Error fetching sitemap:', error);
		res.status(500).json({ error: 'Internal server error' });
	}
});

/**
 * Page state for a trends path, used by the client router.
 * `/api/property/trends/tx/austin` returns the uiData of the HTML page `/property/trends/tx/austin`.
 */
router.get(/^\/property\/trends\/.+$/, async (req, res) => {
	try {
		const result = await loadPropertyTrendsPageState(req);
		if (!result) {
			res.status(404).json({ error: 'Not found' });
			return;
		}
		res.json(result.state.uiData);
	} catch (error) {
		console.error('Error fetching trends:', error);
		res.status(500).json({ error: 'Internal server error' });
	}
});

/**
 * Below-fold geo sections, one call each, loaded when the section scrolls into view
 * (docs/api/geo-sections.md). Query: `path` (geo path) or `lat` + `lng`; homes also take
 * `exclude` (a listing id to leave out). Empty → `null`.
 */
const GEO_SECTIONS = {
	schools: getSchoolsSection,
	places: getPlacesSection,
	market: getMarketSection,
	forSale: (query) => getHomesSection(query, 'sale'),
	sold: (query) => getHomesSection(query, 'sold'),
};

router.get('/geo-section/:section', async (req, res) => {
	if (!Object.hasOwn(GEO_SECTIONS, req.params.section)) {
		res.status(404).json({ error: 'Unknown section' });
		return;
	}
	try {
		const data = await GEO_SECTIONS[req.params.section](req.query);
		res.set('Cache-Control', data ? 'public, max-age=300' : 'no-store');
		res.json(data);
	} catch (error) {
		logStep('geoSection.error', { section: req.params.section, error: String(error) });
		res.status(500).json({ error: 'Internal server error' });
	}
});

router.get('/property/search', async (req, res) => {
	try {
		await sendPropertySearch(req, res);
	} catch (error) {
		console.error('Error fetching properties:', error);
		res.status(500).json({ error: 'Internal server error' });
	}
});

router.get('/property/search/:path(*)', async (req, res) => {
	try {
		const { path } = req.params;
		if (path && path !== 'search') {
			req.query.geoPath = path;
		}
		await sendPropertySearch(req, res);
	} catch (error) {
		console.error('Error fetching properties:', error);
		res.status(500).json({ error: 'Internal server error' });
	}
});

/**
 * @swagger
 * /property/{geoPath}:
 *   get:
 *     summary: Property geo page (JSON)
 *     description: |
 *       Same full page model as the property HTML route `/property/{geoPath}` (e.g. `/property/tx/austin`,
 *       `/property/tx/78717`). Sets `geoPath` on the property config; no canonical-path redirect.
 *     parameters:
 *       - in: path
 *         name: geoPath
 *         required: true
 *         schema:
 *           type: string
 *         description: Pure geo path (state, city, zipcode, county, neighborhood, etc.)
 *         examples:
 *           state:
 *             summary: State
 *             value: tx
 *           city:
 *             summary: City
 *             value: tx/austin
 *           zipcode:
 *             summary: Zipcode
 *             value: tx/78717
 *           county:
 *             summary: County
 *             value: tx/williamson_county
 *     responses:
 *       200:
 *         description: BaseController JSON envelope whose data is uiData (seo, httpHead, metadata, data)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 code:
 *                   type: integer
 *                   example: 200
 *                 data:
 *                   type: object
 *                   description: Property page model from property config get()
 *                 error:
 *                   type: string
 *                   nullable: true
 *                 cost:
 *                   type: integer
 *       500:
 *         description: Server error
 *     tags:
 *       - Property
 */
router.get('/property/:geoPath(*)', async (req, res) => {
	req.query.geoPath = req.params.geoPath;
	const controller = new BaseController(req, res, 'property');
	const result = await controller.get();
	controller.toData(result);
});

export default router;
