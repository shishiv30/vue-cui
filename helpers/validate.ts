/** Input validators shared by forms and server checks. */

export const isPhoneNumber = (value: unknown) => /^\d{10}$/.test(String(value));
export const isEmail = (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value));
export const isZipcode = (value: unknown) => /^\d{5}$/.test(String(value));
export const isPrice = (value: unknown) => Number.isInteger(value) && (value as number) > 0;
/** New passwords: length only; the user service has the last word. */
export const isPassword = (value: unknown) => String(value).length >= 8;
/** One-time code sent by email or SMS. */
export const isCode = (value: unknown) => /^\d{6}$/.test(String(value));
/** A home id as the urls carry it. */
export const isPropertyId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,64}$/.test(value);
export const isObject = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);
/** A real calendar day as `YYYY-MM-DD`. */
export const isDay = (value: unknown) => {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};
/** A US number as typed -> its digits, without a leading 1. */
export const phoneDigits = (value: unknown) =>
	String(value)
		.replace(/[\s().+-]/g, '')
		.replace(/^1(?=\d{10}$)/, '');
/** Text with something in it, at most `max` characters as typed. */
export const isText =
	(max: number) =>
	(value: unknown): value is string =>
		typeof value === 'string' && value.trim().length > 0 && value.length <= max;
/** The `email` field of a request body. */
export const isEmailField = (value: unknown) => isText(200)(value) && isEmail(value);
export type FieldRules = Record<string, (value: unknown) => boolean>;

/**
 * Checks a request body: every rule's field must pass, those in `optional` may be left out, and
 * no other field may be there. `null`: the body is fine.
 */
export function getBadFieldsByBody(body: unknown, rules: FieldRules, optional: string[] = []) {
	const source = isObject(body) ? body : {};
	const bad: Record<string, string> = {};
	for (const [name, rule] of Object.entries(rules)) {
		const value = source[name];
		if (value === undefined) {
			if (!optional.includes(name)) bad[name] = 'required';
		} else if (!rule(value)) bad[name] = 'invalid';
	}
	for (const name of Object.keys(source)) {
		if (!Object.hasOwn(rules, name)) bad[name] = 'invalid';
	}
	return Object.keys(bad).length ? bad : null;
}
