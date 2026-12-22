// Pure match logic of the retired scripts/sync-geo.mjs (kept: CsvTable / parseCsv are shared) (rules: docs/geo-data.md).
// No IO here: the script injects `getJson` and reads / writes the CSV text.

export const NBHD_TYPES = ['M_NEIGHBORHOOD', 'N_NEIGHBORHOOD', 'S_NEIGHBORHOOD', 'R_NEIGHBORHOOD'];

export function slug(text: any) {
	return String(text ?? '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

// Spaces and punctuation removed: `DeWitt County` equals `De Witt County`.
export function squash(text: any) {
	return String(text ?? '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '');
}

// County name key: one trailing type word dropped (County, Parish, Borough, Census Area,
// Municipality, City and Borough), `St.` read as `Saint`. Upstream always appends `County`. A trailing `City` is kept:
// VA independent cities (`Alexandria City`) must not collide with counties (`Charles City County`).
export function countyKey(text: any) {
	return squash(
		String(text ?? '')
			.replace(/\s+(county|parish|borough|census area|municipality|city and borough)$/i, '')
			.replace(/\bst\.?(?=\s)/gi, 'saint'),
	);
}

export function parseCsv(text: string) {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (quoted) {
			if (ch !== '"') field += ch;
			else if (text[i + 1] === '"') ((field += '"'), i++);
			else quoted = false;
		} else if (ch === '"') quoted = true;
		else if (ch === ',') (row.push(field), (field = ''));
		else if (ch === '\n') (row.push(field), rows.push(row), (row = []), (field = ''));
		else if (ch !== '\r') field += ch;
	}
	if (field !== '' || row.length) (row.push(field), rows.push(row));
	return rows;
}

// Same quoting as the source files: every field quoted.
export function toCsv(rows: string[][], eol = '\n') {
	return rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join(eol);
}

// A text cell starting with = + - @ (or tab / CR) runs as a formula when the CSV opens in a
// spreadsheet: it is written with a leading ' and read back without it. Numbers (-97.7) stay as-is.
const FORMULA_START = /^[=+\-@\t\r]/;
export const guardCell = (v: string) =>
	FORMULA_START.test(v) && !Number.isFinite(Number(v)) ? `'${v}` : v;

/** A cell value as written with `guardCell`, without the guard. */
export function readCell(v: string | undefined): string {
	return v && v[0] === "'" && FORMULA_START.test(v.slice(1)) ? v.slice(1) : v || '';
}

export class CsvTable {
	header: string[];
	rows: string[][];
	eol: string;
	tail: string;
	constructor(text: string) {
		const all = parseCsv(text);
		this.header = all[0] || [];
		this.rows = all.slice(1);
		this.eol = text.includes('\r\n') ? '\r\n' : '\n';
		this.tail = text.endsWith('\n') ? this.eol : '';
	}
	get(row: string[], name: string) {
		const i = this.header.indexOf(name);
		return i < 0 ? '' : (row[i] ?? '');
	}
	set(row: string[], name: string, value: any) {
		let i = this.header.indexOf(name);
		if (i < 0) {
			i = this.header.length;
			this.header.push(name);
			this.rows.forEach((r) => r.push(''));
		}
		row[i] = value === undefined || value === null ? '' : String(value);
	}
	inState(st: string) {
		return this.rows.filter((r) => this.get(r, 'state_id') === st);
	}
	toString() {
		return toCsv([this.header, ...this.rows], this.eol) + this.tail;
	}
}

export type GeoTables = {
	cities: CsvTable;
	counties: CsvTable;
	zips: CsvTable;
	nbhds: CsvTable;
};

function level(local: number, matched: number, duplicate = 0) {
	return { local, matched, unmatched: local - matched, duplicate };
}

// Match one state in place. Throws (before any change to that level) when an upstream call fails.
export async function syncState(
	st: string,
	t: GeoTables,
	getJson: (path: string) => Promise<any>,
	log: (msg: string) => void = () => {},
) {
	const lower = st.toLowerCase();
	const missed = {
		city: [] as string[],
		county: [] as string[],
		zip: [] as string[],
		nbhd: [] as string[],
	};

	// City: full name first, then without the trailing ` city`.
	const upCities = new Map<string, any>();
	for (const c of (await getJson(`/state/${st}/cities`)) || []) upCities.set(c.cityBaseUrl, c);
	const localCities = t.cities.inState(st);
	const seenCity = new Map<string, number>();
	let cityHit = 0;
	for (const row of localCities) {
		const name = t.cities.get(row, 'city_ascii');
		const hit =
			upCities.get(`${slug(name)}-${lower}`) ||
			upCities.get(`${slug(name.replace(/\s+city$/i, ''))}-${lower}`);
		t.cities.set(row, 'geo_city_id', hit ? hit.id : '');
		t.cities.set(row, 'geo_county_id', hit ? hit.countyId : '');
		if (hit) (cityHit++, seenCity.set(hit.id, (seenCity.get(hit.id) || 0) + 1));
		else missed.city.push(name);
	}
	const cityDup = [...seenCity.values()].reduce((n, v) => n + v - 1, 0);

	// County: names compared by countyKey.
	const upCounties = new Map<string, any>();
	for (const c of (await getJson(`/state/${st}/counties`)) || [])
		upCounties.set(countyKey(c.name), c);
	const localCounties = t.counties.inState(st);
	let countyHit = 0;
	for (const row of localCounties) {
		const name = t.counties.get(row, 'county_full');
		const hit = upCounties.get(countyKey(name));
		t.counties.set(row, 'geo_county_id', hit ? hit.id : '');
		if (hit) countyHit++;
		else missed.county.push(name);
	}

	// Zip: the `preferred` row of each code.
	const upZips = new Map<string, any>();
	for (const z of (await getJson(`/state/${st}/postalcodes`)) || []) {
		if (z.cityType === 'preferred') upZips.set(String(z.code).padStart(5, '0'), z);
	}
	const localZips = t.zips.inState(st);
	let zipHit = 0;
	for (const row of localZips) {
		const zip = t.zips.get(row, 'zip');
		const hit = upZips.get(zip);
		t.zips.set(row, 'geo_city_id', hit ? hit.cityId : '');
		t.zips.set(row, 'geo_county_id', hit ? hit.countyId : '');
		if (hit) zipHit++;
		else missed.zip.push(zip);
	}

	// Neighborhood: one call per local city, slug of `nameForUrl`, type priority M, N, S, R.
	const cityByLocalId = new Map<string, string[]>();
	localCities.forEach((r) => cityByLocalId.set(t.cities.get(r, 'id'), r));
	const localNbhds = t.nbhds.inState(st);
	const byCity = new Map<string, string[][]>();
	for (const row of localNbhds) {
		const key = t.nbhds.get(row, 'city_id');
		byCity.set(key, [...(byCity.get(key) || []), row]);
	}
	let nbhdHit = 0;
	for (const key of [...byCity.keys()].sort()) {
		const cityRow = cityByLocalId.get(key);
		const geoCityId = cityRow ? t.cities.get(cityRow, 'geo_city_id') : '';
		const index = new Map<string, any>();
		if (geoCityId) {
			log(`${st} neighborhoods city ${key}`);
			const groups = (await getJson(`/city/${geoCityId}/neighborhoods`)) || {};
			for (const type of NBHD_TYPES) {
				for (const n of groups[type] || []) {
					const k = slug(n.nameForUrl);
					if (!index.has(k)) index.set(k, n);
				}
			}
		}
		for (const row of byCity.get(key) || []) {
			const name = t.nbhds.get(row, 'neighborhood_ascii');
			const hit = index.get(slug(name));
			t.nbhds.set(row, 'geo_nbhd_id', hit ? hit.id : '');
			t.nbhds.set(row, 'geo_city_id', hit ? hit.cityId : '');
			t.nbhds.set(row, 'geo_county_id', hit ? hit.countyId : '');
			if (hit) nbhdHit++;
			else missed.nbhd.push(`${name}, ${t.nbhds.get(row, 'city_name')}`);
		}
	}

	const sort = (a: string[]) => [...a].sort();
	return {
		city: level(localCities.length, cityHit, cityDup),
		county: level(localCounties.length, countyHit),
		zip: level(localZips.length, zipHit),
		nbhd: level(localNbhds.length, nbhdHit),
		unmatched: {
			city: sort(missed.city),
			county: sort(missed.county),
			zip: sort(missed.zip),
			nbhd: sort(missed.nbhd),
		},
	};
}

/** Pack rows (arrays in `columns` order) → objects. An empty `aka` is left out, as in the CSV rows. */
export function unpackRows(columns: readonly string[], rows: string[][]): Record<string, string>[] {
	return rows.map((r) =>
		Object.fromEntries(
			columns.map((c, i) => [c, r[i] || '']).filter(([c, v]) => c !== 'aka' || v),
		),
	);
}
