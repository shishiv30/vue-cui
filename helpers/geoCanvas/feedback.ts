/**
 * Geo canvas feedback records (REQ-20261211-geo-canvas-feedback-training, phase 1).
 * Shared by the page (build), the server route (validate + scrub) and the scripts (replay).
 */
import { mergeFilter } from '../filter';
import type { Parsed } from './extract';
import { findTypedPlace } from './typedPlace';

export const FEEDBACK_VERSION = 1;
export const RAW_MAX = 500;

/** Match key of a query: reports, cases and replays of the same text share it. */
export const queryKey = (q: unknown) => String(q).trim().toLowerCase();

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
	input: {
		raw: string;
		lang: string;
		query: string;
		tagged: boolean;
		searched: boolean;
		/** The user's city ("Austin TX") when they shared a location; never the exact point. */
		near?: string;
	};
	/** null when no search ran (`input.searched` false). */
	output: FeedbackOutput | null;
	engine: { extract: string; model: string | null };
	page: { path: string; ua: 'mobile' | 'desktop' };
};

/** Compact form of Parsed.chips: live and struck places, filters, metrics, dimensions. */
export function toFeedbackOutput(parsed: Parsed): FeedbackOutput {
	const live = parsed.chips.filter((c) => !c.supersededBy);
	const filters: Record<string, unknown> = {};
	for (const c of live) mergeFilter(filters, c.dimension?.filter);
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

/** A case in the assertion shape of the vocab cases test, from an expected output. */
export function toCase(
	query: string,
	expected: FeedbackOutput,
	source: string,
	id: string,
	note?: string,
) {
	const live = expected.places.filter((p) => p.live);
	const stances: Record<string, string> = {};
	for (const p of expected.places) if (p.stance) stances[p.path] = p.stance;
	return {
		q: query,
		filter: expected.filters || {},
		metrics: expected.metrics || [],
		dims: expected.dims || [],
		places: live.map((p) => p.path),
		stances,
		expected,
		source,
		id,
		// The admin's final note: why it was wrong, kept for training.
		...(note ? { note } : {}),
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
/** "Austin TX": a city name and state only, so no coordinates or address can get in. */
const CITY = /^[\p{L}][\p{L} .'’-]{0,58} [A-Z]{2}$/u;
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
	// A typed point is the user's: no record of it, scrubbed or not.
	if ([input.raw, input.query].some((text) => findTypedPlace(text)?.kind === 'point')) return null;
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
			...(isStr(input.near, 64) && CITY.test(input.near) ? { near: input.near } : {}),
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

/** One admin action. Any mix of: a rating override, a note, `resolved` (fixed and turned into a test case), `wontfix` (true = ignore, false = reopen). */
export type FeedbackLabel = {
	id: string;
	rating?: FeedbackRating;
	note?: string;
	resolved?: boolean;
	/** Ignored (sent by mistake, not a bug): out of the counts, the bad list and the test cases. */
	wontfix?: boolean;
	ts: string;
	by: 'admin';
};
export type LabeledRecord = FeedbackRecord & {
	labeledBy?: 'admin';
	labelNote?: string;
	resolved?: boolean;
	/** Ignored (sent by mistake, not a bug): out of the counts, the bad list and the test cases. */
	wontfix?: boolean;
};

/**
 * Admin labels on top of the user rating, oldest first: the latest rating and the latest note win,
 * `resolved` sticks and locks the note. Originals are untouched.
 */
export function applyLabels(records: FeedbackRecord[], labels: FeedbackLabel[]): LabeledRecord[] {
	const byId = new Map<
		string,
		{ rating?: FeedbackRating; note?: string; resolved?: boolean; wontfix?: boolean }
	>();
	for (const l of [...labels].sort((a, b) => String(a?.ts).localeCompare(String(b?.ts)))) {
		if (!l?.id) continue;
		const m = byId.get(l.id) || {};
		if (l.rating === 'good' || l.rating === 'bad') m.rating = l.rating;
		// Resolved locks the note: the one given with the fix (or before it) is kept for training.
		if (l.note && !m.resolved) m.note = l.note;
		if (l.resolved === true) m.resolved = true;
		if (typeof l.wontfix === 'boolean') m.wontfix = l.wontfix;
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
			...(m.wontfix && !m.resolved ? { wontfix: true } : {}),
		};
	});
}

/**
 * Why a bad report is not fixed yet, replayed on the canvas path (null = fixed). A report counts
 * as fixed only when it now searches somewhere and its output moved from what the user saw.
 * A workplace (`anchor`) report with no saved city (`near`) can't be replayed where the user was,
 * so it proves nothing (`locate`: the search asks for the location): the admin decides.
 */
export function notFixedReason(
	reported: FeedbackOutput | null,
	now: FeedbackOutput,
	source: string,
	near?: string,
): string | null {
	if (source === 'locate' && !near) return null;
	if (source === 'none' || !now.places.some((p) => p.live)) return 'still no search';
	const unknownCity = source === 'anchor' && !near;
	if (reported && !unknownCity && JSON.stringify(now) === JSON.stringify(reported))
		return 'same output as reported';
	return null;
}
