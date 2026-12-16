/** `[min, max]` as strings; `''` is unbounded. `['', '']` is Any. */
export type RangerPair = [string, string];

/**
 * One click on number `n` (1..max). The first click picks `n` to the end (`max`+).
 * Each next click picks the range between the previous click (`last`) and `n`.
 * The end number means `max`+, so its upper bound is `''`.
 */
export function pickRanger(last: number | null, n: number, max: number) {
	const [lo, hi] = last === null ? [n, max] : [Math.min(last, n), Math.max(last, n)];
	const pair: RangerPair = [String(lo), hi >= max ? '' : String(hi)];
	return { pair, last: n };
}

/** Is button `n` inside the picked pair? Any (both empty) highlights none of the numbers. */
export function rangerActive(pair: RangerPair, n: number, max: number) {
	const [min, top] = pair;
	if (min === '' && top === '') return false;
	return n >= (min === '' ? 1 : Number(min)) && n <= (top === '' ? max : Number(top));
}
