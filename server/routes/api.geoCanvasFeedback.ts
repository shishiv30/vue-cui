// @ts-nocheck
import express from 'express';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { logStep } from '../controllers/realestate.js';
import { validateFeedback } from '../../helpers/geoCanvas/feedback.js';
import { feedbackBuffer, startFeedbackBuffer } from '../geoCanvas/feedbackBuffer.js';
import { MINUTE_MS } from '../../helpers/time.js';

/** POST /api/geo-canvas/feedback: one scrubbed record per rating (no user id, IP or cookie), buffered. */
const router = express.Router();
export const ENGINE =
	process.env.GIT_SHA ||
	`v${JSON.parse(readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')).version}`;
const LIMIT = 30;
const WINDOW_MS = MINUTE_MS;
// In memory only: IP → hits in the current window. Never written anywhere.
const hits = new Map<string, { n: number; at: number }>();
startFeedbackBuffer();

function limited(ip: string) {
	const now = Date.now();
	const h = hits.get(ip);
	if (!h || now - h.at > WINDOW_MS) {
		if (hits.size > 10_000) hits.clear();
		hits.set(ip, { n: 1, at: now });
		return false;
	}
	return ++h.n > LIMIT;
}

router.post('/', express.json({ limit: '8kb' }), async (req, res) => {
	if (limited(req.ip || '-')) return res.status(429).end();
	const record = validateFeedback(req.body, ENGINE, randomUUID);
	if (!record) {
		logStep('geoCanvasFeedback.invalid');
		return res.status(400).json({ error: 'invalid feedback' });
	}
	feedbackBuffer.add(record);
	logStep('geoCanvasFeedback.queued', {
		id: record.id,
		rating: record.rating,
		pending: feedbackBuffer.pending,
	});
	res.status(204).end();
});

export default router;
