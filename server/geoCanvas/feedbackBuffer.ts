// @ts-nocheck
import { EventEmitter } from 'node:events';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { logStep } from '../controllers/realestate.js';
import { FEEDBACK_FLUSH_MS } from '../../helpers/geoCanvas/adminStats.js';

export const FLUSH_MS = FEEDBACK_FLUSH_MS;
export const FLUSH_MAX = 100;
export const FEEDBACK_DIR = path.resolve(process.cwd(), 'logs/geo-canvas-feedback');

/**
 * In-memory queue of feedback records. Flushes to `<dir>/YYYY-MM-DD.jsonl` every `flushMs`,
 * at `flushMax` records, and on shutdown. Events: `record` (record), `flushed` ({ count, files }).
 * `setTimer` / `clearTimer` / `now` are injectable for tests.
 */
export class FeedbackBuffer extends EventEmitter {
	constructor(opts = {}) {
		super();
		this.dir = opts.dir || FEEDBACK_DIR;
		this.flushMs = opts.flushMs ?? FLUSH_MS;
		this.flushMax = opts.flushMax ?? FLUSH_MAX;
		this.setTimer = opts.setTimer || ((fn, ms) => setInterval(fn, ms).unref());
		this.clearTimer = opts.clearTimer || clearInterval;
		this.now = opts.now || (() => new Date());
		this.queue = [];
		this.timer = null;
		this.lastFlush = null;
		this.flushing = Promise.resolve();
	}

	get pending() {
		return this.queue.length;
	}

	start() {
		if (!this.timer) this.timer = this.setTimer(() => this.flush(), this.flushMs);
		return this;
	}

	stop() {
		if (this.timer) this.clearTimer(this.timer);
		this.timer = null;
	}

	add(record) {
		this.queue.push(record);
		this.emit('record', record);
		if (this.queue.length >= this.flushMax) return this.flush();
		return Promise.resolve(0);
	}

	/** Append all queued records to their day files. Returns the count written. */
	flush() {
		this.flushing = this.flushing.then(() => this.write());
		return this.flushing;
	}

	async write() {
		if (!this.queue.length) return 0;
		const batch = this.queue.splice(0);
		const byDay = new Map();
		for (const r of batch) {
			const day = String(r.ts || this.now().toISOString()).slice(0, 10);
			byDay.set(day, (byDay.get(day) || '') + JSON.stringify(r) + '\n');
		}
		try {
			await mkdir(this.dir, { recursive: true });
			for (const [day, text] of byDay) await appendFile(path.join(this.dir, `${day}.jsonl`), text);
		} catch (err) {
			this.queue.unshift(...batch);
			logStep('geoCanvasFeedback.flushError', { message: err.message, count: batch.length });
			return 0;
		}
		this.lastFlush = this.now().toISOString();
		const files = [...byDay.keys()].map((d) => `${d}.jsonl`);
		logStep('geoCanvasFeedback.flushed', { count: batch.length, files });
		this.emit('flushed', { count: batch.length, files });
		return batch.length;
	}
}

export const feedbackBuffer = new FeedbackBuffer();
let started = false;

/** Start the timer and flush on SIGTERM / SIGINT. Safe to call twice. */
export function startFeedbackBuffer(buffer = feedbackBuffer) {
	if (started && buffer === feedbackBuffer) return buffer;
	if (buffer === feedbackBuffer) started = true;
	buffer.start();
	for (const sig of ['SIGTERM', 'SIGINT']) {
		process.once(sig, async () => {
			await buffer.flush();
			process.kill(process.pid, sig);
		});
	}
	return buffer;
}
