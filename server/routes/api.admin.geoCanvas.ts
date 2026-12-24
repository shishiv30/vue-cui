// @ts-nocheck
import express from 'express';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { logStep } from '../utils/requestLog.js';
import { COOKIE, adminEnabled, cookieValue, isAdmin, safeEqual } from '../geoCanvas/adminAuth.js';
import { broadcast } from '../geoCanvas/adminSocket.js';
import { notFixedReason, queryKey, toCase } from '../../helpers/geoCanvas/feedback.js';
import { getGeoIndex } from './api.js';
import {
	CASES_FILE,
	appendLabel,
	listDays,
	readLabels,
	searchRecordsByDay,
	summarize,
} from '../geoCanvas/feedbackStore.js';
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
	const all = day ? await searchRecordsByDay(day) : [];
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

/** Save any of: a note, a rating, `wontfix` (true = ignore the report, false = reopen it). */
router.post('/geo-canvas/label', express.json({ limit: '2kb' }), async (req, res) => {
	const { id, rating, wontfix } = req.body || {};
	const n = note(req.body?.note);
	if (
		!validId(id) ||
		(rating !== undefined && rating !== 'good' && rating !== 'bad') ||
		(wontfix !== undefined && typeof wontfix !== 'boolean')
	)
		return res.status(400).json({ error: 'invalid label' });
	const mark = wontfix === undefined ? {} : { wontfix };
	if (!rating && !n.note && wontfix === undefined)
		return res.status(400).json({ error: 'nothing to save' });
	// A resolved report is final (training data): its note is read-only and it can't be ignored.
	if ((n.note || wontfix) && (await readLabels()).some((l) => l.id === id && l.resolved))
		return res.status(409).json({ error: 'resolved: report is locked' });
	await appendLabel({
		id,
		...(rating ? { rating } : {}),
		...mark,
		...n,
		ts: new Date().toISOString(),
		by: 'admin',
	});
	broadcast('label', { id, ...(rating ? { rating } : {}), ...mark, ...n });
	logStep('geoCanvasAdmin.label', { id, rating, ...mark });
	res.status(204).end();
});

/** Place lookups on local data (schools, POI), built once: the geo index never changes. */
let lookups = null;

/**
 * Mark fixed: replays the record's text on the canvas path. Refused (409) while it still does not
 * search or gives the same output the user rated bad. Else the output becomes a regression case
 * (test/fixtures/geo-canvas-feedback.cases.json, same query replaced) and the record is resolved.
 */
router.post('/geo-canvas/fix', express.json({ limit: '2kb' }), async (req, res) => {
	const { id, day } = req.body || {};
	if (!validId(id) || !/^\d{4}-\d{2}-\d{2}$/.test(String(day)))
		return res.status(400).json({ error: 'invalid fix' });
	const record = (await searchRecordsByDay(day)).find((r) => r.id === id);
	if (!record) return res.status(404).json({ error: 'record not found' });
	const index = getGeoIndex();
	if (!index) return res.status(503).json({ error: 'geo data not loaded' });
	const q = (record.input.query || record.input.raw).trim();
	// Same path as the canvas (NLP tags + runtime place): fixed only if it now really works.
	// Loaded on the first fix: it brings the NLP model, which no other route needs.
	const { loadLookups, replayQuery } = await import('../geoCanvas/replay.js');
	lookups ||= loadLookups(index);
	const { now: expected, source } = await replayQuery(q, index, lookups, record.input.near);
	const reason = notFixedReason(record.output, expected, source, record.input.near);
	if (reason) {
		logStep('geoCanvasAdmin.notFixed', { id, reason });
		return res.status(409).json({ error: `not fixed: ${reason}`, now: expected });
	}
	const n = note(req.body?.note);
	const cases = existsSync(CASES_FILE) ? JSON.parse(readFileSync(CASES_FILE, 'utf8')) : [];
	const key = queryKey(q);
	const next = [
		...cases.filter((c) => queryKey(c.q) !== key),
		toCase(q, expected, 'fixed', id, n.note || record.labelNote),
	];
	writeFileSync(CASES_FILE, JSON.stringify(next, null, '\t') + '\n');
	await appendLabel({ id, resolved: true, ...n, ts: new Date().toISOString(), by: 'admin' });
	broadcast('label', { id, resolved: true, ...n });
	logStep('geoCanvasAdmin.fixed', { id, cases: next.length });
	res.json({ case: next[next.length - 1] });
});

export default router;
