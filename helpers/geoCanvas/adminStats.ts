import { MINUTE_MS } from '../time';
/** Admin dashboard math for geo canvas feedback records (pure, shared by the page and tests). */
export type AdminRecord = {
	id: string;
	ts: string;
	rating: 'good' | 'bad';
	labeledBy?: string;
	labelNote?: string;
	resolved?: boolean;
	wontfix?: boolean;
	input: { query: string; raw?: string; searched?: boolean; near?: string };
	output: null | {
		places: { path: string; live: boolean }[];
		filters: Record<string, unknown>;
		metrics: string[];
		dims: string[];
	};
};

/** Server flushes feedback to disk this often; the console counts down to it. */
export const FEEDBACK_FLUSH_MS = 10 * MINUTE_MS;
export const BUCKET_MS = 10 * MINUTE_MS;
export const BUCKETS = 12;

/** Records that count: a "won't fix" report was a mistake. */
export const counted = <T extends { wontfix?: boolean }>(records: T[]) =>
	records.filter((r) => !r.wontfix);

/** Ratings per 10 minutes, oldest first, ending at the bucket that holds `now`. */
export function bucketRatings(records: AdminRecord[], now = Date.now(), count = BUCKETS) {
	const end = Math.floor(now / BUCKET_MS) * BUCKET_MS;
	const start = end - (count - 1) * BUCKET_MS;
	const good = new Array(count).fill(0);
	const bad = new Array(count).fill(0);
	for (const r of counted(records)) {
		const i = Math.floor((Date.parse(r.ts) - start) / BUCKET_MS);
		if (i < 0 || i >= count) continue;
		(r.rating === 'good' ? good : bad)[i]++;
	}
	const labels = good.map((_, i) => {
		const d = new Date(start + i * BUCKET_MS);
		return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
	});
	return { labels, good, bad };
}

/** First word of the bad queries, most frequent first. No cause field exists yet. */
export function badFirstWords(records: AdminRecord[], limit = 6) {
	const counts = new Map<string, number>();
	for (const r of counted(records)) {
		if (r.rating !== 'bad') continue;
		const w = r.input.query.trim().toLowerCase().split(/\s+/)[0];
		if (w) counts.set(w, (counts.get(w) || 0) + 1);
	}
	return [...counts].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

/** KPI numbers. False reports: admin flipped a bad report to good. */
export function kpis(all: AdminRecord[]) {
	const records = counted(all);
	const good = records.filter((r) => r.rating === 'good').length;
	const flipped = records.filter((r) => r.labeledBy === 'admin').length;
	const falseReports = records.filter((r) => r.labeledBy === 'admin' && r.rating === 'good').length;
	const bad = records.length - good;
	const reported = bad + falseReports;
	return {
		total: records.length,
		good,
		bad,
		flipped,
		falseRate: reported ? Math.round((falseReports / reported) * 100) : 0,
	};
}

/** One-line chip summary of a record's parsed output. */
export function chipsSummary(r: AdminRecord) {
	const o = r.output;
	if (!o) return '';
	return [
		...o.places.filter((p) => p.live).map((p) => p.path),
		...Object.keys(o.filters),
		...o.metrics,
		...o.dims,
	].join(' · ');
}
