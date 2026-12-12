/**
 * Geo canvas feedback records (REQ-20261211-geo-canvas-feedback-training, phase 1).
 * Shared by the page (build), the server route (validate + scrub) and the scripts (replay).
 */
import type { Parsed } from './extract';

export const FEEDBACK_VERSION = 1;
export const RAW_MAX = 500;

export type FeedbackRating = 'good' | 'bad';
export type FeedbackPlace = {
	path: string;
	live: boolean;
	stance: 'prefer' | 'exclude' | null;
	span: [number, number];
};
export type FeedbackOutput = {
	places: FeedbackPlace[];
	filters: Record<string, unknown>;
	metrics: string[];
	dims: string[];
};
export type FeedbackRecord = {
	v: number;
	id: string;
	ts: string;
	rating: FeedbackRating;
	input: { raw: string; lang: string; query: string; tagged: boolean };
	output: FeedbackOutput;
	engine: { extract: string; model: string | null };
	page: { path: string; ua: 'mobile' | 'desktop' };
};

/** Compact form of Parsed.chips: live and struck places, filters, metrics, dimensions. */
export function toFeedbackOutput(parsed: Parsed): FeedbackOutput {
	const live = parsed.chips.filter((c) => !c.supersededBy);
	const filters: Record<string, unknown> = {};
	for (const c of live) Object.assign(filters, c.dimension?.filter);
	return {
		places: parsed.chips
			.filter((c) => c.kind === 'place')
			.map((c) => ({
				path: c.geo?.path || c.label,
				live: !c.supersededBy,
				stance: c.stance || null,
				span: [c.start, c.end],
			})),
		filters,
		metrics: live.filter((c) => c.metric).map((c) => c.metric!.key),
		dims: live.filter((c) => c.dimension).map((c) => c.dimension!.type),
	};
}

// Order matters: emails before phones, phones before street numbers.
const PII: RegExp[] = [
	/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
	/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g,
	/\b\d{1,6}\s+(?:[a-z0-9]+\s+){0,3}(?:st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|way|pl|place|ter|terrace|pkwy|hwy)\b\.?/gi,
];

/** Replace emails, phone numbers and street addresses with `<pii>`. */
export function scrubPii(text: string) {
	return PII.reduce((s, re) => s.replace(re, '<pii>'), text);
}

const isStr = (v: unknown, max = RAW_MAX): v is string => typeof v === 'string' && v.length <= max;
const isStrList = (v: unknown) =>
	Array.isArray(v) && v.length <= 50 && v.every((s) => isStr(s, 80));

/** A cleaned record, or null when the shape is wrong. Server fills id, ts and engine. */
export function validateFeedback(
	body: any,
	engine: string,
	makeId: () => string,
): FeedbackRecord | null {
	const { rating, input, output, page } = body || {};
	if (rating !== 'good' && rating !== 'bad') return null;
	if (!input || !isStr(input.raw) || !input.raw.trim() || !isStr(input.query, RAW_MAX * 2))
		return null;
	if (!output || !Array.isArray(output.places) || output.places.length > 20) return null;
	if (!isStrList(output.metrics) || !isStrList(output.dims)) return null;
	if (!output.filters || typeof output.filters !== 'object' || Array.isArray(output.filters))
		return null;
	if (JSON.stringify(output.filters).length > 2000) return null;
	const places: FeedbackPlace[] = [];
	for (const p of output.places) {
		if (!p || !isStr(p.path, 120) || typeof p.live !== 'boolean') return null;
		if (p.stance !== null && p.stance !== 'prefer' && p.stance !== 'exclude') return null;
		if (!Array.isArray(p.span) || p.span.length !== 2 || !p.span.every(Number.isInteger))
			return null;
		places.push({ path: p.path, live: p.live, stance: p.stance, span: [p.span[0], p.span[1]] });
	}
	return {
		v: FEEDBACK_VERSION,
		id: makeId(),
		ts: new Date().toISOString(),
		rating,
		input: {
			raw: scrubPii(input.raw),
			lang: isStr(input.lang, 10) ? input.lang : 'auto',
			query: scrubPii(input.query),
			tagged: input.tagged === true,
		},
		output: {
			places,
			filters: output.filters,
			metrics: output.metrics,
			dims: output.dims,
		},
		engine: { extract: engine, model: null },
		page: { path: '/geo-canvas', ua: page?.ua === 'mobile' ? 'mobile' : 'desktop' },
	};
}

export type FeedbackLabel = {
	id: string;
	rating: FeedbackRating;
	note?: string;
	ts: string;
	by: 'admin';
};
export type LabeledRecord = FeedbackRecord & { labeledBy?: 'admin'; labelNote?: string };

/** Admin labels override the user rating. The latest label per id wins; originals are untouched. */
export function applyLabels(records: FeedbackRecord[], labels: FeedbackLabel[]): LabeledRecord[] {
	const latest = new Map<string, FeedbackLabel>();
	for (const l of labels) {
		if (!l?.id || (l.rating !== 'good' && l.rating !== 'bad')) continue;
		const prev = latest.get(l.id);
		if (!prev || prev.ts <= l.ts) latest.set(l.id, l);
	}
	return records.map((r) => {
		const l = latest.get(r.id);
		if (!l) return r;
		return { ...r, rating: l.rating, labeledBy: 'admin', ...(l.note ? { labelNote: l.note } : {}) };
	});
}
