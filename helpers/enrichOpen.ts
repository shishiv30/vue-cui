import { akaKey, type EnrichResult } from './enrichSchema';
import { milesBetween } from './geo';

// Pure: no IO. Match open-data items (Wikidata) to base rows by place + name, as enrich results.
// scripts/enrich.mjs `--pull-open` fetches the items; no tokens spent.

type OpenClass = { label: string; category?: string };

/**
 * Wikidata classes per kind (instance of, P31). `category`: the only base POI category the class
 * may enrich (a helipad is not its hospital). One source of truth for the query and the match.
 */
export const OPEN_CLASSES: Record<'poi' | 'school', Record<string, OpenClass>> = {
	poi: {
		Q1248784: { label: 'airport', category: 'airport' },
		Q644371: { label: 'international airport', category: 'airport' },
		Q16917: { label: 'hospital', category: 'hospital' },
		Q3918: { label: 'university', category: 'college_university' },
		Q189004: { label: 'college', category: 'college_university' },
		Q483110: { label: 'stadium', category: 'stadium_arena' },
		Q11315: { label: 'shopping mall', category: 'shopping_mall' },
		Q18691599: { label: 'military base', category: 'military_base' },
	},
	school: {
		Q9826: { label: 'high school' },
		Q149566: { label: 'middle school' },
		Q9842: { label: 'primary school' },
		Q3914: { label: 'school' },
	},
};

/** Anchor categories worth enriching: named, popular places. Offices are mostly curated already. */
export const POI_KINDS = new Set(Object.values(OPEN_CLASSES.poi).map((c) => c.category));

const categoryOf = (it: OpenItem) => OPEN_CLASSES.poi[it.cls || '']?.category;

export type OpenItem = {
	qid: string;
	label: string;
	aka: string[];
	lat: number;
	lng: number;
	website?: string;
	code?: string; // IATA
	cls?: string; // Wikidata class it was asked for (OPEN_CLASSES key)
};

export type BaseRow = {
	id: string;
	name: string;
	lat: number | string;
	lng: number | string;
	city?: string;
	category?: string; // POI rows only
};

/** SPARQL for classes (default: all of the kind) inside a box [south, west, north, east]. */
export function openQuery(
	kind: 'poi' | 'school',
	box: number[],
	only = Object.keys(OPEN_CLASSES[kind]),
): string {
	const [s, w, n, e] = box;
	const classes = only.map((q) => `wd:${q}`).join(' ');
	return `SELECT ?i ?l (GROUP_CONCAT(DISTINCT ?a;separator="|") AS ?aka) (SAMPLE(?c) AS ?coord) (SAMPLE(?w) AS ?web) (SAMPLE(?iata) AS ?code) WHERE {
VALUES ?t {${classes}}
SERVICE wikibase:box { ?i wdt:P625 ?c. bd:serviceParam wikibase:cornerSouthWest "Point(${w} ${s})"^^geo:wktLiteral; wikibase:cornerNorthEast "Point(${e} ${n})"^^geo:wktLiteral. }
?i wdt:P31 ?t. ?i rdfs:label ?l FILTER(lang(?l)="en").
OPTIONAL{?i skos:altLabel ?a FILTER(lang(?a)="en")} OPTIONAL{?i wdt:P856 ?w} OPTIONAL{?i wdt:P238 ?iata}
} GROUP BY ?i ?l`;
}

/** Items from the SPARQL JSON result. */
export function parseOpenItems(json: any, cls?: string): OpenItem[] {
	return (json?.results?.bindings || [])
		.map((b: any) => {
			const m = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord?.value || '');
			return m
				? {
						qid: String(b.i.value).split('/').pop()!,
						label: b.l.value,
						aka: (b.aka?.value || '').split('|').filter(Boolean),
						lng: Number(m[1]),
						lat: Number(m[2]),
						website: b.web?.value,
						code: b.code?.value,
						cls,
					}
				: null;
		})
		.filter(Boolean) as OpenItem[];
}

const STOP = new Set(['the', 'of', 'at', 'and', '&', 'a', 'in']);
const tokens = (s: string) =>
	new Set(
		akaKey(s)
			.split(' ')
			.filter((w) => w && !STOP.has(w)),
	);

/**
 * Name likeness 0..1: shared words over both names' word counts (averaged); over the longer
 * name's only when the shorter is one word ("UTRGV" alone must not match "UTRGV Graduate College").
 */
export function nameScore(a: string, b: string): number {
	const x = tokens(a);
	const y = tokens(b);
	if (!x.size || !y.size) return 0;
	let both = 0;
	x.forEach((w) => y.has(w) && both++);
	const small = Math.min(x.size, y.size);
	const large = Math.max(x.size, y.size);
	return small >= 2 ? (both / small + both / large) / 2 : both / large;
}

// Words that do not tell two places of one kind apart ("Rocori Senior High School" is "Rocori
// High School"). Not here: junior / middle / elementary, science, clinic… those are other places.
const FILLER = new Set(
	'senior sr school schools hospital medical center centre health mall shopping campus main'.split(
		' ',
	),
);

/** Same place by name: every word only one side has is filler, an initial or the row's city. */
export function sameName(row: string, item: string, city = ''): boolean {
	const x = tokens(row);
	const y = tokens(item);
	const towns = tokens(city);
	const shared = [...x].filter((w) => y.has(w));
	// The shared part must name something: "Medical Center" alone does not.
	if (!shared.some((w) => !FILLER.has(w) && !towns.has(w)) && x.size + y.size > 2 * shared.length)
		return false;
	return [...x, ...y].every(
		(w) => (x.has(w) && y.has(w)) || FILLER.has(w) || w.length === 1 || towns.has(w),
	);
}

// A domain ("utdallas.edu") or a code-like id is not a name people type.
const BAD_AKA = /\.[a-z]{2,4}$|^K[A-Z]{3}$|^Q\d+$/; // domain, US ICAO code, Q-id

/**
 * Best item per base row: same kind of place, within `miles`, name score ≥ 0.6 against the label
 * or an alias, and the same place by name (`sameName`; an airport's label skips it, since two
 * are rarely within a mile and their names vary: "Eveleth-Virginia Airport" / "… Municipal
 * Airport"). One
 * item feeds one row and one row takes one item, best score first, then nearest.
 */
export function matchOpen(rows: BaseRow[], items: OpenItem[], miles = 1.25): EnrichResult[] {
	const pairs: { row: BaseRow; it: OpenItem; score: number; d: number }[] = [];
	for (const it of items) {
		const category = categoryOf(it);
		for (const row of rows) {
			if (row.category && category && row.category !== category) continue;
			const lat = Number(row.lat);
			const lng = Number(row.lng);
			if (Math.abs(lat - it.lat) > 0.05 || Math.abs(lng - it.lng) > 0.06) continue;
			const d = milesBetween({ lat, lng }, it);
			if (d > miles) continue;
			const names = [it.label, ...it.aka].filter(
				(n) => (category === 'airport' && n === it.label) || sameName(row.name, n, row.city),
			);
			const score = Math.max(0, ...names.map((n) => nameScore(row.name, n)));
			if (score >= 0.6) pairs.push({ row, it, score, d });
		}
	}
	pairs.sort((a, b) => b.score - a.score || a.d - b.d);
	const usedItems = new Set<string>();
	const byRow = new Map<string, EnrichResult>();
	for (const { row, it, score } of pairs) {
		if (usedItems.has(it.qid) || byRow.has(row.id)) continue;
		usedItems.add(it.qid);
		const airport = categoryOf(it) === 'airport';
		byRow.set(row.id, {
			id: row.id,
			// An airport's 3-letter code counts only as the current IATA code (P238): Wikidata keeps
			// "AUS" on Austin's closed Mueller airport too. Elsewhere it is a name ("UTD").
			aka: [it.label, ...it.aka, ...(it.code ? [it.code] : [])].filter(
				(a) => !BAD_AKA.test(a) && (!airport || !/^[A-Z]{3}$/.test(a) || a === it.code),
			),
			attrs: { wikidata: it.qid, ...(it.website && { website: it.website }) },
			sources: [`https://www.wikidata.org/wiki/${it.qid}`],
			confidence: score === 1 ? 0.8 : 0.65,
		});
	}
	return [...byRow.values()];
}
