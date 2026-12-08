/**
 * Local, offline learning for the geo canvas.
 * - Signal gate: a query is worth answering only when it names a confident place.
 * - Picks: each click on a result is counted per geo path (localStorage); the count becomes a
 *   small, capped score boost, so places the user really means win future ties.
 */
import type { GeoItem } from '../../../../helpers/geoQuery';

const KEY = 'geo-canvas:picks';
const MAX_PATHS = 500;
/** Boost = min(MAX_BOOST, STEP * log2(1 + picks)): 1 pick → 0.6, 3 → 1.2, 15+ → 2. */
const STEP = 0.6;
const MAX_BOOST = 2;

let picks: Record<string, number> | null = null;

function load() {
	if (picks) return picks;
	try {
		picks = JSON.parse(localStorage.getItem(KEY) || '{}');
	} catch {
		picks = {};
	}
	return picks!;
}

/** Learned score for a geo. */
export function geoPrior(item: GeoItem) {
	const n = load()[item.path] || 0;
	return n ? Math.min(MAX_BOOST, STEP * Math.log2(1 + n)) : 0;
}

/** Count a pick; keep only the most picked paths. */
export function rememberPick(path: string) {
	const all = load();
	all[path] = (all[path] || 0) + 1;
	const keys = Object.keys(all);
	if (keys.length > MAX_PATHS) {
		keys.sort((a, b) => all[a] - all[b]);
		for (const k of keys.slice(0, keys.length - MAX_PATHS)) delete all[k];
	}
	try {
		localStorage.setItem(KEY, JSON.stringify(all));
	} catch {
		// Storage full or blocked: learning is optional.
	}
}
