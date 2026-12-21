import { akaKey, type EnrichResult } from './enrichSchema';
import { milesBetween } from './geo';

// Pure: no IO. Match open-data items (Wikidata) to base rows by place + name, as enrich results.
// scripts/enrich.mjs `--pull-open` fetches the items; no tokens spent.

/** Wikidata classes per kind (instance of, P31). One source of truth for the query. */
export const OPEN_CLASSES: Record<'poi' | 'school', Record<string, string>> = {
	poi: {
		Q1248784: 'airport',
		Q644371: 'international airport',
		Q16917: 'hospital',
		Q3918: 'university',
		Q189004: 'college',
		Q483110: 'stadium',
		Q11315: 'shopping mall',
		Q18691599: 'military base',
	},
	school: {
		Q9826: 'high school',
		Q149566: 'middle school',
		Q9842: 'primary school',
		Q3914: 'school',
	},
};

export type OpenItem = {
	qid: string;
	label: string;
	aka: string[];
	lat: number;
	lng: number;
	website?: string;
	code?: string; // IATA
};

export type BaseRow = { id: string; name: string; lat: number | string; lng: number | string };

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
export function parseOpenItems(json: any): OpenItem[] {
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

/** Share of the row's own words that the item names: the whole place beats a part of it. */
const coverage = (row: string, names: string[]) =>
	Math.max(
		...names.map((n) => {
			const y = tokens(n);
			const x = [...tokens(row)];
			return x.filter((w) => y.has(w)).length / (x.length || 1);
		}),
	);

// A domain ("utdallas.edu") or a code-like id is not a name people type.
const BAD_AKA = /\.[a-z]{2,4}$|^K[A-Z]{3}$|^Q\d+$/; // domain, US ICAO code, Q-id

/**
 * Best item per base row: within `miles`, name score ≥ 0.6 against the label or an alias, nearest
 * of the best names. One item feeds one row only (the best-scoring row).
 */
export function matchOpen(rows: BaseRow[], items: OpenItem[], miles = 1.25): EnrichResult[] {
	const best = new Map<string, { row: BaseRow; score: number; cover: number; d: number }>();
	for (const it of items) {
		for (const row of rows) {
			const lat = Number(row.lat);
			const lng = Number(row.lng);
			if (Math.abs(lat - it.lat) > 0.05 || Math.abs(lng - it.lng) > 0.06) continue;
			const d = milesBetween({ lat, lng }, it);
			if (d > miles) continue;
			const score = Math.max(...[it.label, ...it.aka].map((n) => nameScore(row.name, n)));
			if (score < 0.6) continue;
			const cover = coverage(row.name, [it.label, ...it.aka]);
			const old = best.get(it.qid);
			if (
				!old ||
				score > old.score ||
				(score === old.score && (cover > old.cover || (cover === old.cover && d < old.d)))
			)
				best.set(it.qid, { row, score, cover, d });
		}
	}
	const byRow = new Map<string, EnrichResult>();
	for (const it of items) {
		const hit = best.get(it.qid);
		if (!hit || byRow.has(hit.row.id)) continue;
		byRow.set(hit.row.id, {
			id: hit.row.id,
			// A 3-letter code counts only as the current IATA code (P238): Wikidata keeps "AUS"
			// on Austin's closed Mueller airport too.
			aka: [it.label, ...it.aka, ...(it.code ? [it.code] : [])].filter(
				(a) => !BAD_AKA.test(a) && (!/^[A-Z]{3}$/.test(a) || a === it.code),
			),
			attrs: { wikidata: it.qid, ...(it.website && { website: it.website }) },
			sources: [`https://www.wikidata.org/wiki/${it.qid}`],
			confidence: hit.score === 1 ? 0.8 : 0.65,
		});
	}
	return [...byRow.values()];
}
