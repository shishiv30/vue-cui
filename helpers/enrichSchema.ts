import { CsvTable, guardCell, readCell, toCsv } from './geoSync';
import { foldGeoText } from './geo';

// Pure: no IO. Sidecar enrichment for POI, workplace and school rows: data/poi-enrich/<st>.csv
// and data/schools-enrich/<st>.csv, keyed by the base row `id`. Base rows are never edited.
// scripts/enrich.mjs writes the sidecars; the packs (server/routes/api.ts) add `aka`.

export const ENRICH_COLUMNS = [
	'id',
	'aka',
	'attrs',
	'sources',
	'confidence',
	'reviewed_at',
	'status',
] as const;

export type EnrichRow = Record<(typeof ENRICH_COLUMNS)[number], string>;

export const ENRICH_STATUS = ['auto', 'reviewed', 'rejected'] as const;

/** Allowed attrs and their kind. Anything else is dropped on merge. */
export const ENRICH_ATTRS: Record<string, 'url' | 'text' | 'int' | 'list'> = {
	website: 'url',
	wikidata: 'text', // Q-id
	wikipedia: 'url',
	osm_id: 'text', // node/123, way/123
	phone: 'text',
	parent: 'text', // parent org or district
	founded: 'int', // year
	employees: 'int',
	students: 'int',
	industry: 'text',
	mascot: 'text',
	programs: 'list', // IB, AP, magnet, STEM…
	hours: 'text',
	note: 'text',
};

export const ENRICH_KINDS = ['employer', 'school', 'poi'] as const;
export type EnrichKind = (typeof ENRICH_KINDS)[number];

/** Sidecar folder for a kind (employer and poi share data/poi-enrich). */
export const enrichDir = (kind: EnrichKind) =>
	kind === 'school' ? 'data/schools-enrich' : 'data/poi-enrich';

/** Alias match key: folded, punctuation as space, lowercase. */
export const akaKey = (s: string) =>
	foldGeoText(String(s || ''))
		.toLowerCase()
		.replace(/[^a-z0-9&]+/g, ' ')
		.trim();

/** Unique aliases, not equal to the name, 2..60 chars. */
export function cleanAka(name: string, aka: string[]): string[] {
	const seen = new Set([akaKey(name)]);
	const out: string[] = [];
	for (const a of aka) {
		const v = String(a || '')
			.replace(/\|/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
		const k = akaKey(v);
		// A leading part of the name ("T-Mobile" of "T-Mobile - Frisco") already matches by
		// name words; as an alias it would rank a branch like the brand itself.
		if (k.length < 2 || v.length > 60 || seen.has(k) || akaKey(name).startsWith(`${k} `))
			continue;
		seen.add(k);
		out.push(v);
	}
	return out;
}

const URL_RE = /^https?:\/\/[^\s"<>]+$/i;

/** Attrs kept: known keys, valid values. */
export function cleanAttrs(
	attrs: Record<string, unknown>,
): Record<string, string | number | string[]> {
	const out: Record<string, string | number | string[]> = {};
	for (const [k, v] of Object.entries(attrs || {})) {
		const kind = ENRICH_ATTRS[k];
		if (!kind || v === null || v === undefined || v === '') continue;
		if (kind === 'url' && typeof v === 'string' && URL_RE.test(v)) out[k] = v;
		else if (kind === 'int' && Number.isInteger(Number(v)) && Number(v) > 0) out[k] = Number(v);
		else if (kind === 'list' && Array.isArray(v)) {
			const list = v.map((x) => String(x).trim()).filter((x) => x && x.length <= 40);
			if (list.length) out[k] = [...new Set(list)].slice(0, 12);
		} else if (kind === 'text' && typeof v !== 'object' && String(v).trim().length <= 120)
			out[k] = String(v).trim();
	}
	return out;
}

/** One researched result (from a haiku review batch or the open-source pull). */
export type EnrichResult = {
	id: string;
	aka?: string[];
	attrs?: Record<string, unknown>;
	sources?: string[];
	confidence?: number;
	status?: string;
};

/**
 * Merge results into the sidecar rows. `names` = id → base name; an unknown id is skipped
 * (base ids are frozen). A result without a source URL is skipped. Aliases and attrs add to what
 * is there; a reviewed row is not downgraded to auto; `rejected` wins.
 */
export function mergeEnrich(
	rows: EnrichRow[],
	results: EnrichResult[],
	names: Map<string, string>,
	today: string,
): { rows: EnrichRow[]; added: number; updated: number; skipped: string[] } {
	const byId = new Map(rows.map((r) => [r.id, { ...r }]));
	let added = 0;
	let updated = 0;
	const skipped: string[] = [];
	for (const res of results) {
		const id = String(res?.id || '');
		const name = names.get(id);
		const sources = (res.sources || []).filter((s) => URL_RE.test(String(s)));
		if (name === undefined || !sources.length) {
			skipped.push(id);
			continue;
		}
		const old = byId.get(id);
		const aka = cleanAka(name, [...(old?.aka ? old.aka.split('|') : []), ...(res.aka || [])]);
		const attrs = {
			...(old?.attrs ? JSON.parse(old.attrs) : {}),
			...cleanAttrs(res.attrs || {}),
		};
		const status =
			res.status === 'rejected' || old?.status === 'rejected'
				? 'rejected'
				: res.status === 'reviewed' || old?.status === 'reviewed'
					? 'reviewed'
					: 'auto';
		const conf = Math.max(0, Math.min(1, Number(res.confidence ?? old?.confidence ?? 0.5)));
		byId.set(id, {
			id,
			aka: aka.join('|'),
			attrs: Object.keys(attrs).length ? JSON.stringify(attrs) : '',
			sources: [...new Set([...(old?.sources ? old.sources.split('|') : []), ...sources])].join(
				'|',
			),
			confidence: conf.toFixed(2),
			reviewed_at: today,
			status,
		});
		if (old) updated++;
		else added++;
	}
	const out = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	return { rows: out, added, updated, skipped };
}

export function parseEnrich(text: string): EnrichRow[] {
	const t = new CsvTable(text);
	return t.rows.map(
		(r) => Object.fromEntries(ENRICH_COLUMNS.map((c) => [c, readCell(t.get(r, c))])) as EnrichRow,
	);
}

export function enrichToCsv(rows: EnrichRow[]): string {
	const body = rows.map((r) => ENRICH_COLUMNS.map((c) => guardCell(r[c] || '')));
	return toCsv([[...ENRICH_COLUMNS], ...body]) + '\n';
}

/** id → aka ("a|b") of the usable rows (not rejected). */
export function akaById(rows: EnrichRow[]): Map<string, string> {
	return new Map(rows.filter((r) => r.aka && r.status !== 'rejected').map((r) => [r.id, r.aka]));
}
