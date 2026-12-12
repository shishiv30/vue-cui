/**
 * Local POI service: nearby places from the Overture US table in PostgreSQL + PostGIS.
 *
 * Same path and response shape as the upstream POI SOA, so only POI_API_DOMAIN changes.
 * `id` is the Overture id here (unique), not the category id as upstream did.
 * Contract: docs/api/poi.md. Load data: poi-service/sync.sh. Docs: docs/poi-service.md.
 *
 * Env: POI_SERVICE_PORT (default 3100), POI_DATABASE_URL (default postgres://localhost/poi).
 */
import express from 'express';
import pg from 'pg';
import { POI_CATEGORIES } from '../helpers/poiCategories.js';

const port = Number(process.env.POI_SERVICE_PORT || 3100);
const databaseUrl = process.env.POI_DATABASE_URL || 'postgres://localhost/poi';
const METERS_PER_MILE = 1609.344;

/** Category ids, names and Overture types: helpers/poiCategories.ts. */
const CATEGORIES = Object.fromEntries(POI_CATEGORIES.map((c) => [c.id, c]));

const categoryIdByType = new Map<string, number>();
for (const cat of POI_CATEGORIES) {
	for (const type of cat.types) categoryIdByType.set(type, cat.id);
}

const upper = (value: unknown) => String(value ?? '').toUpperCase();

const pool = new pg.Pool({
	connectionString: databaseUrl,
	max: 10,
	statement_timeout: 5000,
});

const app = express();

app.get('/health', (_req, res) => {
	res.json({ ok: true });
});

app.get('/latlng/:latlng/radius/:miles/categoryids/:ids/places', async (req, res) => {
	const [lat, lng] = req.params.latlng.split(',').map(Number);
	const miles = Number(req.params.miles);
	const ids = req.params.ids
		.split(',')
		.map(Number)
		.filter((id) => CATEGORIES[id]);

	if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90) {
		return res.status(400).json({ error: 'bad lat,lng' });
	}
	if (!(miles > 0 && miles <= 10) || ids.length === 0) {
		return res.status(400).json({ error: 'bad radius or categoryids' });
	}

	const types = ids.flatMap((id) => CATEGORIES[id].types);
	// Local only: `?perCategory=N` keeps the N nearest of each Overture type (city packs), not the
	// 200 nearest overall.
	const perCategory = Math.min(200, Math.max(0, Math.floor(Number(req.query.perCategory) || 0)));
	try {
		// One point, one distance per row; ST_DWithin uses the GiST index.
		const near = `WITH origin AS (SELECT ST_MakePoint($2, $1)::geography AS point)
			SELECT p.id, p.name, p.category, p.address, p.city, p.region, p.zipcode,
			       p.lat, p.lng, ST_Distance(p.geom, origin.point) AS distance
			  FROM poi p, origin
			 WHERE ST_DWithin(p.geom, origin.point, $3) AND p.category = ANY($4)`;
		const sql = perCategory
			? `SELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY category ORDER BY distance) AS n
			     FROM (${near}) near) ranked
			    WHERE n <= ${perCategory} ORDER BY distance`
			: `${near} ORDER BY distance LIMIT 200`;
		const { rows } = await pool.query(sql, [lat, lng, miles * METERS_PER_MILE, types]);

		const places = rows.map((row) => {
			const categoryId = categoryIdByType.get(row.category) as number;
			return {
				id: row.id,
				name: upper(row.name),
				categoryId,
				categoryName: CATEGORIES[categoryId].name,
				poiTypeName: upper(row.category.replace(/_/g, ' ')),
				distance: Number(row.distance),
				address: upper(row.address),
				city: upper(row.city),
				state: String(row.region ?? '').replace(/^US-/, ''),
				zipcode: row.zipcode ?? '',
				latitude: row.lat,
				longitude: row.lng,
				rating: null,
			};
		});

		const found = new Set(places.map((place) => place.categoryId));
		const availableCategories = ids
			.filter((id) => found.has(id))
			.map((id) => ({
				categoryId: id,
				categoryName: CATEGORIES[id].name,
				displayOrder: CATEGORIES[id].displayOrder,
			}));

		res.json({ availableCategories, places });
	} catch (err) {
		console.error('poi query failed', (err as Error).message);
		res.status(500).json({ error: 'poi query failed' });
	}
});

app.listen(port, () => {
	console.log(`POI service on :${port}`);
});
