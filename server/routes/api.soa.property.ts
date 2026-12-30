// @ts-nocheck
import { authentication } from '../middleware/authentication.js';
import { privately } from '../middleware/private.js';
import express from 'express';
import { soa } from '../soa/index.js';

const router = express.Router();
router.use(express.json());

function sendJson(res, data) {
	res.json(data);
}

function handleSoaError(res, error) {
	console.error('SOA Property API error:', error);
	const status =
		error.message === 'PROPERTY_API_DOMAIN is not configured'
			? 503
			: error.message === 'propertyId is required' ||
				  error.message === 'prId is required' ||
				  error.message === 'Property API path required'
				? 400
				: 500;
	const match = error.message?.match(/: (\d{3}) /);
	const fallbackStatus = match ? Number(match[1]) : status;
	res.status(fallbackStatus).json({ error: error.message || 'Internal server error' });
}

// --- Explicit SOA property routes (order: specific before catch-all) ---

/**
 * @swagger
 * /soa/property/getPropertyByPath:
 *   get:
 *     summary: Get property by path (MLS public record associations URL)
 *     description: Proxies to SOA GET /mlsPublicRecordAssociations/url. Query param path is remapped to url.
 *     parameters:
 *       - in: query
 *         name: url
 *         schema: { type: string }
 *         description: Property URL path (sent to SOA as url)
 *       - in: query
 *         name: path
 *         schema: { type: string }
 *         description: Alternative to url; remapped to url for SOA
 *     responses:
 *       200:
 *         description: MLS public record associations response (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       400:
 *         description: Bad request (missing or invalid params)
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *       404:
 *         description: Not found (SOA returned 404)
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 */
async function searchPropertyByPathHandler(req, res) {
	try {
		sendJson(res, await soa.listing.searchPropertyByPath(req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

/**
 * @swagger
 * /soa/property/getPropertyHistoryById:
 *   get:
 *     summary: Get property history by prId (query)
 *     description: Proxies to SOA GET /properties/{prId}/histories. Pass prId in query.
 *     parameters:
 *       - in: query
 *         name: prId
 *         required: true
 *         schema:
 *           type: string
 *           example: "45a6f0ff-21ec-45f6-8a35-69de1bc9368d"
 *         description: MLS public record id
 *     responses:
 *       200:
 *         description: Property histories (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       400:
 *         description: prId is required
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 * /soa/property/getPropertyHistoryById/{prId}:
 *   get:
 *     summary: Get property history by prId (path)
 *     description: Proxies to SOA GET /properties/{prId}/histories. Pass prId in path.
 *     parameters:
 *       - in: path
 *         name: prId
 *         required: true
 *         schema:
 *           type: string
 *           example: "45a6f0ff-21ec-45f6-8a35-69de1bc9368d"
 *         description: MLS public record id
 *     responses:
 *       200:
 *         description: Property histories (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       400:
 *         description: prId is required
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 */
async function searchPropertyHistoryByIdHandler(req, res) {
	try {
		const prId = req.params.prId ?? req.query.prId;
		sendJson(res, await soa.listing.searchPropertyHistoryById(prId, req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

/**
 * @swagger
 * /soa/property/getPropertyListingInfoById:
 *   get:
 *     summary: Get property primary listing info by ID (v2, query)
 *     description: Proxies to SOA GET /properties/{propertyId}/primary-listing. Pass propertyId in query.
 *     parameters:
 *       - in: query
 *         name: propertyId
 *         required: true
 *         schema: { type: string }
 *         description: Property ID
 *     responses:
 *       200:
 *         description: Primary listing info v2 (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       400:
 *         description: propertyId is required
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 * /soa/property/getPropertyListingInfoById/{propertyId}:
 *   get:
 *     summary: Get property primary listing info by ID (v2, path)
 *     description: Proxies to SOA GET /properties/{propertyId}/primary-listing. Pass propertyId in path.
 *     parameters:
 *       - in: path
 *         name: propertyId
 *         required: true
 *         schema: { type: string }
 *         description: Property ID
 *     responses:
 *       200:
 *         description: Primary listing info v2 (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       400:
 *         description: propertyId is required
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 */
async function searchPropertyListingInfoByIdHandler(req, res) {
	try {
		const propertyId = req.params.propertyId ?? req.query.propertyId;
		sendJson(res, await soa.listing.searchPropertyListingInfoById(propertyId, req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

/**
 * @swagger
 * /soa/property/searchHouse:
 *   post:
 *     summary: Search house (nearby search v2)
 *     description: Wraps searchHouse and proxies to SOA POST /listings/nearbysearch/v2.
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               geo:
 *                 type: object
 *                 description: Geo input with state/city/county/zipcode/neighborhood and optional type.
 *                 additionalProperties: true
 *               filter:
 *                 type: object
 *                 description: Nearby-search filter fields merged onto the SOA body.
 *                 additionalProperties: true
 *             description: searchHouse wrapper payload.
 *           example:
 *             geo:
 *               city: Austin
 *               state: TX
 *               type: city
 *             filter:
 *               pageIndex: 1
 *               maxCountPerPage: 5
 *               minPrice: 100000
 *               minBed: 1
 *               minBath: 2
 *               propertyTypes: ['SINGLE_FAMILY_HOUSE', 'CONDO']
 *               hasPhoto: true
 *     responses:
 *       200:
 *         description: Nearby search results (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       401:
 *         description: login_required
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 */
async function searchHousesByGeoHandler(req, res) {
	try {
		const body = req.body && typeof req.body === 'object' ? req.body : {};
		const geo = body.geo && typeof body.geo === 'object' ? body.geo : body;
		const filter = body.filter && typeof body.filter === 'object' ? body.filter : null;
		sendJson(res, await soa.listing.searchHousesByGeo(geo, filter, req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

/**
 * @swagger
 * /soa/property/getNearbyForSaleHouseByLocation:
 *   get:
 *     summary: Get nearby for-sale houses by location
 *     description: Proxies to SOA GET /listings/nearbysearch/v2. All query params forwarded.
 *     parameters:
 *       - in: query
 *         name: lat
 *         schema: { type: number }
 *         description: Latitude
 *       - in: query
 *         name: lng
 *         schema: { type: number }
 *         description: Longitude
 *       - in: query
 *         name: radius
 *         schema: { type: number }
 *         description: Search radius (usage per SOA spec)
 *       - in: query
 *         name: limit
 *         schema: { type: integer }
 *         description: Max results (if supported by SOA)
 *     responses:
 *       200:
 *         description: Nearby for-sale listings (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 */
async function searchNearbyHousesByPointHandler(req, res) {
	try {
		sendJson(res, await soa.listing.searchNearbyHousesByPoint(req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

/**
 * @swagger
 * /soa/property/getNearbySoldHouseByLocation:
 *   get:
 *     summary: Get nearby sold houses by location
 *     description: Proxies to SOA GET /listings/nearbysoldsearch. All query params forwarded.
 *     parameters:
 *       - in: query
 *         name: lat
 *         schema: { type: number }
 *         description: Latitude
 *       - in: query
 *         name: lng
 *         schema: { type: number }
 *         description: Longitude
 *       - in: query
 *         name: radius
 *         schema: { type: number }
 *         description: Search radius (usage per SOA spec)
 *     responses:
 *       200:
 *         description: Nearby sold listings (structure from Property SOA)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               description: Response shape defined by Property SOA API
 *               additionalProperties: true
 *       503:
 *         description: PROPERTY_API_DOMAIN not configured
 *         content:
 *           application/json:
 *             schema: { type: object, properties: { error: { type: string } } }
 *     tags:
 *       - SOA Property
 */
async function searchNearbySoldHousesByPointHandler(req, res) {
	try {
		sendJson(res, await soa.listing.searchNearbySoldHousesByPoint(req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

router.get('/getPropertyByPath', searchPropertyByPathHandler);
router.get('/getPropertyHistoryById', searchPropertyHistoryByIdHandler);
router.get('/getPropertyHistoryById/:prId', searchPropertyHistoryByIdHandler);
router.get('/getPropertyListingInfoById', searchPropertyListingInfoByIdHandler);
router.get('/getPropertyListingInfoById/:propertyId', searchPropertyListingInfoByIdHandler);
router.post('/searchHouse', privately, authentication(), searchHousesByGeoHandler);
router.get('/getNearbyForSaleHouseByLocation', searchNearbyHousesByPointHandler);
router.get('/getNearbySoldHouseByLocation', searchNearbySoldHousesByPointHandler);

export default router;
