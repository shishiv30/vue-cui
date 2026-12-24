/**
 * The filter query format (docs/integration/links/standard.md), for any content type.
 * Pure: a type brings its own fields, keys and values.
 */

export type FilterField = {
	key: string;
	kind: 'range' | 'number' | 'one' | 'many' | 'flag' | 'ids';
	/** Allowed values of `one` and `many`, lowercase. */
	values?: string[];
	/** Value -> path word. At most one field per type. */
	inPath?: Record<string, string>;
	/** Written as `key[]` and also read from it. `many` and `ids` always are. */
	brackets?: boolean;
	/** `one` only: the value is matched as it is, without trim and lowercase. */
	exact?: boolean;
};

export type Range = { min?: number; max?: number };
export type Filter = Record<string, any>;

const isList = (field: FilterField) =>
	field.kind === 'many' || field.kind === 'ids' || Boolean(field.brackets);
const isBlank = (value: unknown) => value === undefined || value === null || value === '';
const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

function parseRange(value: unknown): Range | undefined {
	const parts = typeof value === 'string' ? value.split('_') : [];
	if (parts.length !== 2) {
		return undefined;
	}
	const range: Range = {};
	if (parts[0] !== '') range.min = Number(parts[0]);
	if (parts[1] !== '') range.max = Number(parts[1]);
	const numbers = Object.values(range);
	return numbers.length && numbers.every(Number.isFinite) ? range : undefined;
}

function toList(raw: unknown, keepCase: boolean): string[] {
	if (isBlank(raw)) {
		return [];
	}
	return (Array.isArray(raw) ? raw : [raw])
		.map((value) => String(value).trim())
		.map((value) => (keepCase ? value : value.toLowerCase()))
		.filter(Boolean);
}

/** One value of a query, or `undefined` when it is missing or bad. */
function readValue(field: FilterField, raw: unknown) {
	const allowed = (value: string) => !field.values || field.values.includes(value);
	switch (field.kind) {
		case 'range':
			return parseRange(first(raw));
		case 'number': {
			const number = isBlank(raw) ? NaN : Number(first(raw));
			return Number.isFinite(number) ? number : undefined;
		}
		case 'flag':
			return String(first(raw)).toLowerCase() === 'true' || undefined;
		case 'one': {
			// only the first value counts: a bad one does not fall through to the next
			const exact = isBlank(first(raw)) ? undefined : String(first(raw));
			const value = field.exact ? exact : toList(raw, false)[0];
			return value !== undefined && allowed(value) ? value : undefined;
		}
		default: {
			const list = toList(raw, field.kind === 'ids').filter(allowed);
			return list.length ? list : undefined;
		}
	}
}

/** Query string or query object (string or string[] values) → values by key. */
export function parseFilter(
	fields: FilterField[],
	query: string | Record<string, unknown> = {},
): Filter {
	let source = query as Record<string, unknown>;
	if (typeof query === 'string') {
		const params = new URLSearchParams(query);
		source = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
	}
	const filter: Filter = {};
	for (const field of fields) {
		const listed = isList(field) ? source[`${field.key}[]`] : undefined;
		const value = readValue(field, listed !== undefined ? listed : source[field.key]);
		if (value !== undefined) {
			filter[field.key] = value;
		}
	}
	return filter;
}

/** Values by key → query object, in field order. Values are written as given. */
export function queryByFields(fields: FilterField[], filter: Filter = {}) {
	const query: Record<string, any> = {};
	for (const field of fields) {
		let value = filter[field.key];
		if (field.kind === 'range') {
			const [min, max] = [value?.min, value?.max].map((n) => (isBlank(n) ? '' : String(n)));
			value = min || max ? `${min}_${max}` : undefined;
		} else if (field.kind === 'flag') {
			value = value === true ? 'true' : undefined;
		} else if (field.kind === 'many' || field.kind === 'ids') {
			value = value?.length ? value : undefined;
		} else {
			value = isBlank(value) ? undefined : String(value);
		}
		if (value !== undefined) {
			query[isList(field) ? `${field.key}[]` : field.key] = value;
		}
	}
	return query;
}

/** Values by key → query string, in field order. */
export function formatFilter(fields: FilterField[], filter: Filter = {}): string {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(queryByFields(fields, filter))) {
		if (Array.isArray(value)) {
			value.forEach((item) => params.append(key, item));
		} else if (value !== '') {
			params.append(key, value);
		}
	}
	return params.toString();
}
