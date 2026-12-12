// @ts-nocheck
import express from 'express';
import { logStep } from '../controllers/realestate.js';
import { COOKIE, adminEnabled, cookieValue, isAdmin, safeEqual } from '../geoCanvas/adminAuth.js';
import { broadcast } from '../geoCanvas/adminSocket.js';
import { appendLabel, listDays, readRecords, summarize } from '../geoCanvas/feedbackStore.js';

/** Admin routes for geo canvas feedback. No ADMIN_TOKEN env → 404 (feature off). */
const router = express.Router();

router.use((req, res, next) => (adminEnabled() ? next() : res.status(404).end()));

router.post('/login', express.json({ limit: '1kb' }), (req, res) => {
	const token = typeof req.body?.token === 'string' ? req.body.token : '';
	if (!token || !safeEqual(token, process.env.ADMIN_TOKEN)) {
		logStep('geoCanvasAdmin.loginFailed');
		return res.status(401).json({ error: 'invalid token' });
	}
	res.cookie(COOKIE, cookieValue(), {
		httpOnly: true,
		sameSite: 'strict',
		secure: process.env.NODE_ENV === 'production',
		maxAge: 12 * 3600_000,
		path: '/',
	});
	logStep('geoCanvasAdmin.loggedIn');
	res.status(204).end();
});

router.use('/geo-canvas', (req, res, next) =>
	isAdmin(req.headers.cookie) ? next() : res.status(401).json({ error: 'login required' }),
);

router.get('/geo-canvas/records', async (req, res) => {
	const days = await listDays();
	const day = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.day)) ? String(req.query.day) : days[0];
	const rating = req.query.rating === 'good' || req.query.rating === 'bad' ? req.query.rating : '';
	const q = String(req.query.q || '').toLowerCase();
	const all = day ? await readRecords(day) : [];
	const records = all.filter(
		(r) => (!rating || r.rating === rating) && (!q || r.input.query.toLowerCase().includes(q)),
	);
	logStep('geoCanvasAdmin.records', { day, count: records.length });
	res.json({ days, day, stats: summarize(all), records });
});

router.post('/geo-canvas/label', express.json({ limit: '2kb' }), async (req, res) => {
	const { id, rating, note } = req.body || {};
	if (typeof id !== 'string' || !id || id.length > 80 || (rating !== 'good' && rating !== 'bad'))
		return res.status(400).json({ error: 'invalid label' });
	const label = {
		id,
		rating,
		...(typeof note === 'string' && note ? { note: note.slice(0, 200) } : {}),
		ts: new Date().toISOString(),
		by: 'admin',
	};
	await appendLabel(label);
	broadcast('label', { id, rating, by: 'admin' });
	logStep('geoCanvasAdmin.label', { id, rating });
	res.status(204).end();
});

export default router;
