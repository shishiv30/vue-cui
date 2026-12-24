/** Value mapping: upstream answer -> `HomeValue` (helpers/types/value.ts). Pure. */
import type { HomeValue } from '../../../helpers/types/value.js';

const dollars = (n: unknown) => (typeof n === 'number' && n > 0 ? Math.round(n) : 0);

/** All four or nothing: the page never shows one number alone. */
export function toHomeValue(raw: any): HomeValue | null {
	const value = dollars(raw?.valuation);
	const low = dollars(raw?.minValuation);
	const high = dollars(raw?.maxValuation);
	const date = typeof raw?.valuationDate === 'string' ? raw.valuationDate : '';
	return value && low && high && date ? { value, low, high, date } : null;
}
