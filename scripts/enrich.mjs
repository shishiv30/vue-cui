// Enrichment job for POI, workplace and school rows (skill: .claude/skills/poi-enrich).
//   npm run enrich -- --plan --state TX --kind employer|school|poi [--limit 100] [--batch 25]
//   npm run enrich -- --merge <result.json> --state TX --kind school
//   npm run enrich -- --pull-open --state TX --kind poi|school   (Wikidata, no tokens)
//   npm run enrich -- --report [--state TX]
//   npm run enrich -- --check [--state TX] [--since HEAD] [--sample 3]   (rule check of changed rows, no tokens)
// Writes sidecars only (data/poi-enrich, data/schools-enrich). Base rows are never edited.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CsvTable, readCell } from '../helpers/geoSync.ts';
import {
	ENRICH_ATTRS,
	ENRICH_COLUMNS,
	ENRICH_KINDS,
	ENRICH_STATUS,
	akaKey,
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
	// 1st..99th percentile box: a few stray rows (another state's coords) would make the box
	// huge and the query time out.
	const pct = (v) => {
		const x = [...v].sort((a, b) => a - b);
		return [x[Math.floor(x.length * 0.01)], x[Math.ceil(x.length * 0.99) - 1]];
	};
	const [s0, n0] = pct(rows.map((r) => Number(r.lat)));
	const [w0, e0] = pct(rows.map((r) => Number(r.lng)));
	const box = [s0 - 0.05, w0 - 0.05, n0 + 0.05, e0 + 0.05];
	// One class per request: one query for all classes can pass Wikidata's 60 s limit. A class
	// that still times out is asked again in 4 quarter boxes (big states: FL, WA airports).
	const ask = async (q, b) => {
		const url = `https://query.wikidata.org/sparql?${new URLSearchParams({ query: openQuery(kind, b, [q]) })}`;
		try {
			const res = await fetch(url, {
				headers: {
					Accept: 'application/sparql-results+json',
					'User-Agent': 'open-data-enrich/0.1',
				},
			});
			return res.ok ? parseOpenItems(await res.json()) : null;
		} catch (err) {
			console.warn(`wikidata ${q}: ${err.message}`); // network drop: the quarter retry asks again
			return null;
		} finally {
			await new Promise((r) => setTimeout(r, 1000));
		}
	};
	const items = [];
	for (const q of Object.keys(OPEN_CLASSES[kind])) {
		let got = await ask(q, box);
		if (!got) {
			const [s, w, n, e] = box;
			const [mLat, mLng] = [(s + n) / 2, (w + e) / 2];
			const quarters = [
				[s, w, mLat, mLng],
				[s, mLng, mLat, e],
				[mLat, w, n, mLng],
				[mLat, mLng, n, e],
			];
			got = [];
			for (const b of quarters) {
				const part = await ask(q, b);
				if (part) got.push(...part);
				else console.warn(`wikidata ${q} ${OPEN_CLASSES[kind][q]} ${b.join(',')}: skipped`);
			}
		}
		items.push(...got);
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
} else if (has('check')) {
	// Diff each sidecar against git (--since, default HEAD), then rule-check only changed rows.
	// Prints counts, issues with 3 examples each, and a few random changed rows to eyeball.
	const since = opt('since', 'HEAD');
	const sample = Number(opt('sample', 3));
	const today = new Date().toISOString().slice(0, 10);
	const gitText = (file) => {
		try {
			return execFileSync('git', ['show', `${since}:${file}`], {
				encoding: 'utf8',
				stdio: 'pipe',
				maxBuffer: 1 << 28,
			});
		} catch {
			return '';
		}
	};
	const names = (dir, lc) =>
		new Map(rowsOf(readTable(`data/${dir}/${lc}.csv`)).map((r) => [r.id, r.name]));
	const stats = { files: 0, added: 0, changed: 0, removed: 0, same: 0 };
	const issues = {};
	const changedRows = [];
	const flag = (rule, file, id, detail = '') => {
		const list = (issues[rule] ||= []);
		list.push(`${file} ${id} ${detail}`.trim());
	};
	for (const dir of ['poi-enrich', 'schools-enrich']) {
		const files = fs.existsSync(`data/${dir}`)
			? fs.readdirSync(`data/${dir}`).filter((f) => /^[a-z]{2}\.csv$/.test(f))
			: [];
		for (const f of files) {
			const lc = f.slice(0, 2);
			if (state && lc !== state.toLowerCase()) continue;
			const file = `data/${dir}/${f}`;
			const text = fs.readFileSync(file, 'utf8');
			const header = text.slice(0, text.indexOf('\n')).replace(/"/g, '').split(',');
			if (header.join() !== ENRICH_COLUMNS.join()) flag('bad header', file, '', header.join());
			const now = parseEnrich(text);
			const was = new Map(parseEnrich(gitText(file) || '').map((r) => [r.id, JSON.stringify(r)]));
			stats.files++;
			const base = new Map([...names('poi', lc), ...names('schools', lc)]);
			const seen = new Set();
			for (const r of now) {
				if (seen.has(r.id)) flag('duplicate id', file, r.id);
				seen.add(r.id);
				const old = was.get(r.id);
				was.delete(r.id);
				if (old === JSON.stringify(r)) {
					stats.same++;
					continue;
				}
				stats[old ? 'changed' : 'added']++;
				changedRows.push({ file, ...r });
				if (!base.has(r.id)) flag('id not in base data', file, r.id);
				if (!ENRICH_STATUS.includes(r.status)) flag('bad status', file, r.id, r.status);
				const c = Number(r.confidence);
				if (!(c >= 0 && c <= 1)) flag('confidence out of 0..1', file, r.id, r.confidence);
				if (!/^\d{4}-\d{2}-\d{2}$/.test(r.reviewed_at))
					flag('bad reviewed_at', file, r.id, r.reviewed_at);
				else if (r.reviewed_at > today) flag('reviewed_at in future', file, r.id, r.reviewed_at);
				if (!r.aka && !r.attrs) flag('empty row', file, r.id);
				const srcs = r.sources ? r.sources.split('|') : [];
				if (!srcs.length) flag('no sources', file, r.id);
				if (srcs.some((u) => !/^https?:\/\/\S+$/.test(u))) flag('bad source url', file, r.id);
				const akas = r.aka ? r.aka.split('|') : [];
				const keys = akas.map(akaKey);
				if (new Set(keys).size < keys.length) flag('duplicate aka', file, r.id, r.aka);
				const name = base.get(r.id);
				if (name && keys.includes(akaKey(name))) flag('aka equals name', file, r.id, name);
				if (akas.some((a) => a.length < 2 || a.length > 60)) flag('aka length', file, r.id, r.aka);
				if (r.attrs) {
					let attrs;
					try {
						attrs = JSON.parse(r.attrs);
					} catch {
						flag('attrs not json', file, r.id);
						continue;
					}
					for (const [k, v] of Object.entries(attrs)) {
						const type = ENRICH_ATTRS[k];
						if (!type) flag('unknown attr', file, r.id, k);
						else if (type === 'url' && !/^https?:\/\/\S+$/.test(String(v)))
							flag('bad attr url', file, r.id, `${k}=${v}`);
						else if (type === 'int' && !Number.isInteger(v))
							flag('attr not int', file, r.id, `${k}=${v}`);
						else if (type === 'list' && !Array.isArray(v)) flag('attr not list', file, r.id, k);
					}
					if (attrs.wikidata && !/^Q\d+$/.test(attrs.wikidata))
						flag('bad wikidata id', file, r.id, attrs.wikidata);
					if (attrs.founded && (attrs.founded < 1600 || attrs.founded > +today.slice(0, 4)))
						flag('founded out of range', file, r.id, attrs.founded);
				}
			}
			stats.removed += was.size;
			for (const id of was.keys()) flag('row removed', file, id);
		}
	}
	const pick = changedRows.sort(() => Math.random() - 0.5).slice(0, sample);
	console.log(JSON.stringify(stats));
	for (const [rule, list] of Object.entries(issues)) {
		console.log(`! ${rule}: ${list.length}  e.g. ${list.slice(0, 3).join(' ; ')}`);
	}
	if (!Object.keys(issues).length) console.log('no issues');
	for (const r of pick) console.log('sample', JSON.stringify(r).slice(0, 300));
	if (Object.keys(issues).length) process.exitCode = 1;
} else {
	console.log('usage: --plan | --merge <file> | --report | --check (see header)');
}
