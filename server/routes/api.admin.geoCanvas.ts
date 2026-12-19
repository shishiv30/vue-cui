// @ts-nocheck
import express from 'express';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { logStep } from '../controllers/realestate.js';
import { COOKIE, adminEnabled, cookieValue, isAdmin, safeEqual } from '../geoCanvas/adminAuth.js';
import { broadcast } from '../geoCanvas/adminSocket.js';
import { extractQuery } from '../../helpers/geoCanvas/extract.js';
import { toFeedbackOutput } from '../../helpers/geoCanvas/feedback.js';
import { OUT as CASES_FILE, toCase } from '../../scripts/feedback-promote.mjs';
import { getGeoIndex } from './api.js';
import { appendLabel, listDays, readRecords, summarize } from '../geoCanvas/feedbackStore.js';
import { HOUR_MS } from '../../helpers/time.js';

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
		maxAge: 12 * HOUR_MS,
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

// Last test round written by scripts/geo-test-reporter.mjs (npm run test:geo-report).
const TEST_RESULTS = path.resolve('test/results/geo-canvas.json');
router.get('/geo-canvas/tests', (req, res) => {
	const data = existsSync(TEST_RESULTS) ? JSON.parse(readFileSync(TEST_RESULTS, 'utf8')) : null;
	logStep('geoCanvasAdmin.tests', { total: data?.total || 0, failed: data?.failed || 0 });
	res.json(data || { runAt: null, total: 0, failed: 0, tests: [] });
});

const note = (v) => (typeof v === 'string' && v.trim() ? { note: v.trim().slice(0, 200) } : {});
const validId = (id) => typeof id === 'string' && id && id.length <= 80;

/** Save a note (and optionally a rating) on a record. */
router.post('/geo-canvas/label', express.json({ limit: '2kb' }), async (req, res) => {
	const { id, rating } = req.body || {};
	const n = note(req.body?.note);
	if (!validId(id) || (rating !== undefined && rating !== 'good' && rating !== 'bad'))
		return res.status(400).json({ error: 'invalid label' });
	if (!rating && !n.note) return res.status(400).json({ error: 'nothing to save' });
	await appendLabel({
		id,
		...(rating ? { rating } : {}),
		...n,
		ts: new Date().toISOString(),
		by: 'admin',
	});
	broadcast('label', { id, ...(rating ? { rating } : {}), ...n });
	logStep('geoCanvasAdmin.label', { id, rating });
	res.status(204).end();
});

/**
 * Mark fixed: the current parser output for the record's text becomes a regression case
 * (test/fixtures/geo-canvas-feedback.cases.json, same query replaced), then the record is resolved.
 */
router.post('/geo-canvas/fix', express.json({ limit: '2kb' }), async (req, res) => {
	const { id, day } = req.body || {};
	if (!validId(id) || !/^\d{4}-\d{2}-\d{2}$/.test(String(day)))
		return res.status(400).json({ error: 'invalid fix' });
	const record = (await readRecords(day)).find((r) => r.id === id);
	if (!record) return res.status(404).json({ error: 'record not found' });
	const index = getGeoIndex();
	if (!index) return res.status(503).json({ error: 'geo data not loaded' });
	const q = (record.input.query || record.input.raw).trim();
	const expected = toFeedbackOutput(extractQuery(q, null, index));
	const cases = existsSync(CASES_FILE) ? JSON.parse(readFileSync(CASES_FILE, 'utf8')) : [];
	const key = q.toLowerCase();
	const next = [
		...cases.filter((c) => c.q.trim().toLowerCase() !== key),
		toCase(q, expected, 'fixed', id),
	];
	writeFileSync(CASES_FILE, JSON.stringify(next, null, '\t') + '\n');
	const n = note(req.body?.note);
	await appendLabel({ id, resolved: true, ...n, ts: new Date().toISOString(), by: 'admin' });
	broadcast('label', { id, resolved: true, ...n });
	logStep('geoCanvasAdmin.fixed', { id, cases: next.length });
	res.json({ case: next[next.length - 1] });
});

export default router;
