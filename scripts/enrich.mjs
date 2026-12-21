// Enrichment job for POI, workplace and school rows (skill: .claude/skills/poi-enrich).
//   npm run enrich -- --plan --state TX --kind employer|school|poi [--limit 100] [--batch 25]
//   npm run enrich -- --merge <result.json> --state TX --kind school
//   npm run enrich -- --pull-open --state TX --kind poi|school   (Wikidata, no tokens)
//   npm run enrich -- --report [--state TX]
// Writes sidecars only (data/poi-enrich, data/schools-enrich). Base rows are never edited.
import fs from 'node:fs';
import path from 'node:path';
import { CsvTable, readCell } from '../helpers/geoSync.ts';
import {
	ENRICH_KINDS,
	enrichDir,
	enrichToCsv,
	mergeEnrich,
	parseEnrich,
} from '../helpers/enrichSchema.ts';
import { OPEN_CLASSES, matchOpen, openQuery, parseOpenItems } from '../helpers/enrichOpen.ts';

const args = process.argv.slice(2);
const opt = (k, d) => {
	const i = args.indexOf(`--${k}`);
	return i < 0 ? d : args[i + 1];
};
const has = (k) => args.includes(`--${k}`);
const state = String(opt('state', '')).toUpperCase();
const kind = opt('kind', 'employer');
if (!ENRICH_KINDS.includes(kind)) throw new Error(`bad --kind ${kind}`);

// Anchor kinds worth a review (named, popular). Offices are mostly employers already curated.
const POI_KINDS = new Set([
	'airport',
	'hospital',
	'college_university',
	'shopping_mall',
	'stadium_arena',
	'military_base',
]);

const readTable = (file) =>
	fs.existsSync(file) ? new CsvTable(fs.readFileSync(file, 'utf8')) : null;
const rowsOf = (t) =>
	t ? t.rows.map((r) => Object.fromEntries(t.header.map((c) => [c, readCell(t.get(r, c))]))) : [];

/** Base rows of a kind in a state, review priority first. */
function baseRows(k, st) {
	const lc = st.toLowerCase();
	if (k === 'employer') {
		const ids = new Set(rowsOf(readTable(`data/poi/${lc}.csv`)).map((r) => r.id));
		return rowsOf(readTable('data/poi-curated/employers.csv'))
			.filter((r) => r.state === st && ids.has(r.id))
			.map((r) => ({
				id: r.id,
				name: r.name,
				city: r.city,
				state: st,
				lat: r.lat,
				lng: r.lng,
				hint: `${r.employer} ${r.kind} ${r.address}`,
			}));
	}
	if (k === 'poi') {
		return rowsOf(readTable(`data/poi/${lc}.csv`))
			.filter((r) => POI_KINDS.has(r.category) && !r.id.startsWith('curated:'))
			.map((r) => ({
				id: r.id,
				name: r.name,
				city: r.city,
				state: st,
				lat: r.lat,
				lng: r.lng,
				hint: r.category,
			}));
	}
	return rowsOf(readTable(`data/schools/${lc}.csv`))
		.filter((r) => r.nces_status !== 'closed')
		.sort((a, b) => Number(b.enrollment || 0) - Number(a.enrollment || 0))
		.map((r) => ({
			id: r.id,
			name: r.name,
			city: r.city,
			state: st,
			lat: r.lat,
			lng: r.lng,
			hint: `${r.level} ${r.grades} ${r.mode} ${r.district_name} nces:${r.nces_id}`.trim(),
		}));
}

// Not worth a web review: a person ("Martinez Raul Dr"), a firm, a gate, a dean's office. The
// sample review (REQ-20261219-poi-enrich round 1) found most such anchors unfindable.
const JUNK = /\b(dr|md|dds|do|pa|pllc|llc|inc|ltd|dean|gate \d+)\.?$|\b(dean|gate \d+)\b/i;

const sidecar = (k, st) => path.join(enrichDir(k), `${st.toLowerCase()}.csv`);
const readSidecar = (k, st) =>
	fs.existsSync(sidecar(k, st)) ? parseEnrich(fs.readFileSync(sidecar(k, st), 'utf8')) : [];

/** Merge results into the sidecar of `kind` / `state`; employer and poi share one sidecar. */
function mergeInto(results) {
	const names = new Map(
		(kind === 'school'
			? baseRows('school', state)
			: [...baseRows('employer', state), ...baseRows('poi', state)]
		).map((r) => [r.id, r.name]),
	);
	const today = new Date().toISOString().slice(0, 10);
	const out = mergeEnrich(readSidecar(kind, state), results, names, today);
	fs.mkdirSync(enrichDir(kind), { recursive: true });
	fs.writeFileSync(sidecar(kind, state), enrichToCsv(out.rows));
	console.log(
		JSON.stringify({
			file: sidecar(kind, state),
			added: out.added,
			updated: out.updated,
			skipped: out.skipped.length,
		}),
	);
}

if (has('plan')) {
	if (!state) throw new Error('--state needed');
	const done = new Set(readSidecar(kind, state).map((r) => r.id));
	const todo = baseRows(kind, state)
		.filter((r) => !done.has(r.id) && !(kind === 'poi' && JUNK.test(r.name)))
		.slice(0, Number(opt('limit', 100)));
	const size = Number(opt('batch', 25));
	const dir = path.join(enrichDir(kind), 'queue');
	fs.mkdirSync(dir, { recursive: true });
	const files = [];
	for (let i = 0; i < todo.length; i += size) {
		const f = path.join(
			dir,
			`${kind}-${state.toLowerCase()}-${String(i / size + 1).padStart(3, '0')}.json`,
		);
		fs.writeFileSync(f, JSON.stringify({ kind, state, rows: todo.slice(i, i + size) }, null, 1));
		files.push(f);
	}
	console.log(JSON.stringify({ kind, state, rows: todo.length, batches: files }, null, 1));
} else if (has('merge')) {
	if (!state) throw new Error('--state needed');
	const input = JSON.parse(fs.readFileSync(opt('merge'), 'utf8'));
	mergeInto(Array.isArray(input) ? input : input.results);
} else if (has('pull-open')) {
	if (!state || kind === 'employer') throw new Error('--state and --kind poi|school needed');
	const rows = baseRows(kind, state).filter((r) => r.lat && r.lng);
	const lats = rows.map((r) => Number(r.lat));
	const lngs = rows.map((r) => Number(r.lng));
	const box = [Math.min(...lats), Math.min(...lngs), Math.max(...lats), Math.max(...lngs)];
	// One class per request: one query for all classes can pass Wikidata's 60 s limit.
	const items = [];
	for (const q of Object.keys(OPEN_CLASSES[kind])) {
		const url = `https://query.wikidata.org/sparql?${new URLSearchParams({ query: openQuery(kind, box, [q]) })}`;
		const res = await fetch(url, {
			headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'open-data-enrich/0.1' },
		});
		if (!res.ok) {
			console.warn(`wikidata ${q} ${OPEN_CLASSES[kind][q]}: ${res.status}, skipped`);
			continue;
		}
		items.push(...parseOpenItems(await res.json()));
		await new Promise((r) => setTimeout(r, 1000));
	}
	const results = matchOpen(rows, items);
	console.log(JSON.stringify({ items: items.length, matched: results.length }));
	mergeInto(results);
} else if (has('report')) {
	const report = {};
	for (const k of ENRICH_KINDS) {
		const states = state
			? [state]
			: fs
					.readdirSync(enrichDir(k))
					.filter((f) => /^[a-z]{2}\.csv$/.test(f))
					.map((f) => f.slice(0, 2).toUpperCase());
		for (const st of states) {
			const base = baseRows(k, st);
			const ids = new Set(base.map((r) => r.id));
			const rows = readSidecar(k, st).filter((r) => ids.has(r.id) && r.status !== 'rejected');
			report[`${k}:${st}`] = {
				base: base.length,
				enriched: rows.length,
				withAka: rows.filter((r) => r.aka).length,
				withAttrs: rows.filter((r) => r.attrs).length,
				pct: base.length ? +((100 * rows.length) / base.length).toFixed(1) : 0,
			};
		}
	}
	console.log(JSON.stringify(report, null, 1));
} else {
	console.log('usage: --plan | --merge <file> | --report (see header)');
}
