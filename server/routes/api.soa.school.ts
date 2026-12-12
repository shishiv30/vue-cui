// @ts-nocheck
import express from 'express';
import config from '../config.js';
import { readFileSync } from 'fs';
import path from 'path';
import { fetchFromSoa } from '../controllers/realestate.js';
import { CsvTable } from '../../helpers/geoSync.js';

const router = express.Router();
router.use(express.json());

function sendJson(res, data) {
	res.json(data);
}

function getSchoolApiDomain() {
	if (!config.schoolApiDomain) {
		throw new Error('SCHOOL_API_DOMAIN is not configured');
	}
	return config.schoolApiDomain;
}

function handleSoaError(res, error) {
	console.error('SOA School API error:', error);
	const status =
		error.message === 'SCHOOL_API_DOMAIN is not configured'
			? 503
			: error.message === 'School API path required'
				? 400
				: 500;
	const match = error.message?.match(/: (\d{3}) /);
	const fallbackStatus = match ? Number(match[1]) : status;
	res.status(fallbackStatus).json({ error: error.message || 'Internal server error' });
}

// --- Explicit SOA school routes (order: specific before catch-all) ---

/**
 * @swagger
 * /soa/school/property/locations/{latLng}/assignedSchools:
 *   get:
 *     summary: Get nearby schools by location (lat,lng in one segment, e.g. 40.7,-74.0)
 *     tags:
 *       - SOA School
 */
export async function getSchoolBaseInfo(schoolId, query = {}) {
	const id = schoolId == null ? '' : String(schoolId).trim();
	if (!id) {
		throw new Error('schoolId is required');
	}
	const domain = getSchoolApiDomain();
	return fetchFromSoa(domain, 'GET', '/baseInfo', {
		query: { ...query, id },
	});
}

// Local school rows (data/schools/<st>.csv) by id, per state, cached.
const localSchools = new Map<string, Map<string, Record<string, string>>>();

/** One school from our open-data CSV, in the `/baseInfo` shape (no boundaryId). */
export function getLocalSchool(schoolId, state) {
	const st = String(state || '').toLowerCase();
	if (!/^[a-z]{2}$/.test(st)) return null;
	let byId = localSchools.get(st);
	if (!byId) {
		byId = new Map();
		try {
			const t = new CsvTable(
				readFileSync(path.join(process.cwd(), 'data/schools', `${st}.csv`), 'utf8'),
			);
			for (const r of t.rows) {
				const row = Object.fromEntries(t.header.map((c) => [c, t.get(r, c)]));
				byId.set(row.id, row);
			}
		} catch {
			// state not synced
		}
		localSchools.set(st, byId);
	}
	const r = byId.get(String(schoolId));
	if (!r) return null;
	return {
		id: r.id,
		name: r.name,
		state: r.state,
		level: r.level,
		type: r.mode,
		districtName: r.district_name,
		rating: Number(r.rating) || 0,
		location: { lat: Number(r.lat), lon: Number(r.lng) },
	};
}

export async function getNearbySchoolsByLocation(latLng, query = {}) {
	const domain = getSchoolApiDomain();
	const path = `/property/locations/${encodeURIComponent(latLng)}/assignedSchools`;
	return fetchFromSoa(domain, 'GET', path, { query });
}

/** Top public schools of a city by rating (docs/api/school.md §4.1). All 5 query params required. */
export async function getCitySchools(cityId, size = 5) {
	const domain = getSchoolApiDomain();
	return fetchFromSoa(domain, 'GET', `/cities/${encodeURIComponent(cityId)}/schools/sortable`, {
		query: { page: 1, size, type: 'PUBLIC', sort: 'RATING', order: 'DESC' },
	});
}

/** Top public schools of a zipcode or neighborhood (docs/api/geo-sections.md); same query as cities. */
export async function getGeoSchools(level: 'zipcodes' | 'neighborhoods', id, size = 5) {
	const domain = getSchoolApiDomain();
	return fetchFromSoa(domain, 'GET', `/${level}/${encodeURIComponent(id)}/schools/sortable`, {
		query: { page: 1, size, type: 'PUBLIC', sort: 'RATING', order: 'DESC' },
	});
}

async function getNearbySchoolsByLocationHandler(req, res) {
	try {
		sendJson(res, await getNearbySchoolsByLocation(req.params.latLng, req.query));
	} catch (error) {
		handleSoaError(res, error);
	}
}

router.get('/property/locations/:latLng/assignedSchools', getNearbySchoolsByLocationHandler);

export default router;
