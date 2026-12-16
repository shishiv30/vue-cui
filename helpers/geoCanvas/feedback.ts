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
	/** `searched` false: voted on typed text that never ran (the user got stuck before a search). */
	input: { raw: string; lang: string; query: string; tagged: boolean; searched: boolean };
	/** null when no search ran (`input.searched` false). */
	output: FeedbackOutput | null;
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
	const searched = input.searched !== false;
	const base = {
		v: FEEDBACK_VERSION,
		id: makeId(),
		ts: new Date().toISOString(),
		rating,
		input: {
			raw: scrubPii(input.raw),
			lang: isStr(input.lang, 10) ? input.lang : 'auto',
			query: scrubPii(input.query),
			tagged: input.tagged === true,
			searched,
		},
		engine: { extract: engine, model: null },
		page: { path: '/geo-canvas', ua: page?.ua === 'mobile' ? 'mobile' : 'desktop' },
	} as const;
	// No search ran: nothing was parsed, so the output is null.
	if (!searched && output == null) return { ...base, output: null };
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
		...base,
		output: { places, filters: output.filters, metrics: output.metrics, dims: output.dims },
	};
}

/** One admin action. Any mix of: a rating override, a note, `resolved` (fixed and turned into a test case). */
export type FeedbackLabel = {
	id: string;
	rating?: FeedbackRating;
	note?: string;
	resolved?: boolean;
	ts: string;
	by: 'admin';
};
export type LabeledRecord = FeedbackRecord & {
	labeledBy?: 'admin';
	labelNote?: string;
	resolved?: boolean;
};

/**
 * Admin labels on top of the user rating, oldest first: the latest rating and the latest note win,
 * `resolved` sticks. Originals are untouched.
 */
export function applyLabels(records: FeedbackRecord[], labels: FeedbackLabel[]): LabeledRecord[] {
	const byId = new Map<string, { rating?: FeedbackRating; note?: string; resolved?: boolean }>();
	for (const l of [...labels].sort((a, b) => String(a?.ts).localeCompare(String(b?.ts)))) {
		if (!l?.id) continue;
		const m = byId.get(l.id) || {};
		if (l.rating === 'good' || l.rating === 'bad') m.rating = l.rating;
		if (l.note) m.note = l.note;
		if (l.resolved === true) m.resolved = true;
		byId.set(l.id, m);
	}
	return records.map((r) => {
		const m = byId.get(r.id);
		if (!m) return r;
		return {
			...r,
			...(m.rating ? { rating: m.rating, labeledBy: 'admin' as const } : {}),
			...(m.note ? { labelNote: m.note } : {}),
			...(m.resolved ? { resolved: true } : {}),
		};
	});
}
