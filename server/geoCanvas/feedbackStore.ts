// @ts-nocheck
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { FEEDBACK_DIR, feedbackBuffer } from './feedbackBuffer.js';
import { counted } from '../../helpers/geoCanvas/adminStats.js';
import { applyLabels } from '../../helpers/geoCanvas/feedback.js';
import { soa } from '../soa/index.js';

const LABELS = 'labels.jsonl';

/** Regression cases: written by "Mark fixed" and scripts/feedback-promote.mjs. */
export const CASES_FILE = path.resolve('test/fixtures/geo-canvas-feedback.cases.json');

function parseLines(text: string) {
	const out = [];
	for (const line of text.split('\n')) {
		if (!line.trim()) continue;
		try {
			out.push(JSON.parse(line));
		} catch {
			// skip a torn line
		}
	}
	return out;
}

async function readJsonl(file: string) {
	try {
		return parseLines(await readFile(file, 'utf8'));
	} catch {
		return [];
	}
}

/** Days with a day file or unflushed records (UTC), newest first. */
export async function listDays(dir = FEEDBACK_DIR, buffer = feedbackBuffer) {
	let files = [];
	try {
		files = (await readdir(dir))
			.filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
			.map((f) => f.slice(0, 10));
	} catch {
		// no dir yet
	}
	const queued = buffer.queue.map((r) => String(r.ts).slice(0, 10));
	return [...new Set([...files, ...queued])].sort().reverse();
}

export const readLabels = (dir = FEEDBACK_DIR) => readJsonl(path.join(dir, LABELS));

export async function appendLabel(label, dir = FEEDBACK_DIR) {
	await mkdir(dir, { recursive: true });
	await appendFile(path.join(dir, LABELS), JSON.stringify(label) + '\n');
}

/** Records saved before SOA-07 name filters in upstream words. */
const toOurWords = (r) =>
	r.output
		? { ...r, output: { ...r.output, filters: soa.listing.fromSoaFilter(r.output.filters) } }
		: r;

/** Day file + unflushed buffer (that day), with admin labels applied. Newest first. */
export async function searchRecordsByDay(day: string, dir = FEEDBACK_DIR, buffer = feedbackBuffer) {
	const saved = await readJsonl(path.join(dir, `${day}.jsonl`));
	const seen = new Set(saved.map((r) => r.id));
	const queued = buffer.queue.filter((r) => String(r.ts).startsWith(day) && !seen.has(r.id));
	const all = [...saved, ...queued].sort((a, b) => b.ts.localeCompare(a.ts));
	return applyLabels(all.map(toOurWords), await readLabels(dir));
}

export function summarize(all, buffer = feedbackBuffer) {
	const records = counted(all);
	const good = records.filter((r) => r.rating === 'good').length;
	const flipped = records.filter((r) => r.labeledBy === 'admin').length;
	return {
		total: records.length,
		good,
		bad: records.length - good,
		flipped,
		pending: buffer.pending,
		lastFlush: buffer.lastFlush,
	};
}
