/** Display formatters shared by server mappers and Vue components. */

/** 100000 -> "100,000" (integer part only). */
export function formatNumber(value: unknown): string {
	const whole = String(value ?? '').split('.')[0];
	return /^\d+$/.test(whole) ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : whole;
}

const SQFT_PER_ACRE = 43560;
const ACRE_THRESHOLD_SQFT = 20000;

/** Under 20,000 sqft as sqft, else acres. */
export function formatSqft(value: number): string {
	return value < ACRE_THRESHOLD_SQFT
		? `${formatNumber(value)} sqft`
		: `${(value / SQFT_PER_ACRE).toFixed(1)} acres`;
}

const SHORT_UNITS = ['K', 'M', 'B', 'T'];

/** 3 significant digits: 999, 1.23K, 12.3K, 123K, 1.5M, 2B, 3T. Non-numbers pass through. */
export function formatShortNumber<T>(value: T): string | T {
	const num = Number(value);
	if (!Number.isFinite(num)) return value;
	const abs = Math.abs(num);
	if (abs < 1000) return String(Math.round(num));
	let i = Math.min(SHORT_UNITS.length, Math.floor(Math.log10(abs) / 3));
	let scaled = num / 1000 ** i;
	// 999.9K rounds up to 1000K: step to the next unit
	if (Math.abs(Number(scaled.toPrecision(3))) >= 1000 && i < SHORT_UNITS.length) {
		i += 1;
		scaled = num / 1000 ** i;
	}
	return Number(scaled.toPrecision(3)) + SHORT_UNITS[i - 1];
}

export function formatTrim<T>(value: T): T | string {
	return typeof value === 'string' ? value.trim() : value;
}

/** "1 Main St, Austin, TX 78701"; empty parts are skipped. */
export function formatAddress(street?: string, city?: string, state?: string, zip?: string) {
	return [street, city, state && zip ? `${state} ${zip}` : state].filter(Boolean).join(', ');
}
