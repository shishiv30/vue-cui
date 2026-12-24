/** `POST /api/track` (docs/integration/platform/tracking.md): raw events go to log lines. */
import express, { type Request, type Response } from 'express';
import { guard } from '../middleware/guard.js';
import { sendResult } from '../utils/sendResult.js';
import { fail, ok } from '../../helpers/types/result.js';
import { cleanEvent } from '../../helpers/trackEvents.js';

const MAX_EVENTS = 50;
const router = express.Router();

/**
 * @openapi
 * /track:
 *   post:
 *     summary: A batch of page events. Unknown events and data keys are dropped.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [events]
 *             properties:
 *               events:
 *                 type: array
 *                 maxItems: 50
 *                 items:
 *                   type: object
 *                   properties:
 *                     component: { type: string }
 *                     event: { type: string }
 *                     data: { type: object }
 *     responses:
 *       200: { description: "`{ ok: true }`" }
 *       400: { description: "invalid_input" }
 *       403: { description: "not_allowed: bad origin" }
 *       429: { description: "too_many" }
 *     tags: [Tracking]
 */
router.post('/', guard({ rate: { max: 60 }, maxBody: '16kb' }), (req: Request, res: Response) => {
	const events = req.body?.events;
	if (!Array.isArray(events) || events.length > MAX_EVENTS) {
		return sendResult(res, fail('invalid_input'));
	}
	// Not `logStep`: production drops its detail. No cookie, session, IP or request data here.
	for (const event of events.map(cleanEvent)) {
		if (event) console.log(JSON.stringify({ step: 'track', ...event }));
	}
	sendResult(res, ok(undefined));
});

export default router;
