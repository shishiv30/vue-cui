/**
 * Geo parser evaluation: scores extractQuery on every existing case file.
 * Usage: npx tsx scripts/geo-eval.mjs [--out <file>] [--write-baseline] [--compare] [--margin 0.005]
 * Cases (no new format): test/fixtures/geoVocabCases.js, geo-canvas-feedback.cases.json,
 * geoCanvasSentences.js, useCases200.js. Each case asserts only the groups it lists.
 * Split: hash of the query text puts ~20% of cases in `holdout`, the rest in `tune`.
 * geo-vocab-evolve must read only tune failures: never fix, tune or look at holdout cases.
 * Run result: test/results/geo-eval-last.json (ignored). Baseline: test/fixtures/geo-eval-baseline.json.
 * --tune-failures prints the failing tune queries (the only list geo-vocab-evolve may read).
 * --compare exits 1 only when a guarded metric drops more than the margin (latency is reported, never failing).
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { filterEntries, mergeFilter } from '../helpers/filter.ts';
import { buildReply } from '../helpers/geoCanvas/reply.ts';
import { loadIndex } from '../server/geoCanvas/replay.ts';
import { REPLY_TEMPLATES } from '../data/comps/geoReplyTemplates.js';
import vocabCases from '../test/fixtures/geoVocabCases.js';
import sentences from '../test/fixtures/geoCanvasSentences.js';
import useCases from '../test/fixtures/useCases200.js';

export const OUT = 'test/results/geo-eval-last.json';
export const BASELINE = 'test/fixtures/geo-eval-baseline.json';
const FEEDBACK = 'test/fixtures/geo-canvas-feedback.cases.json';
const PARAPHRASES = 'test/fixtures/geoParaphrases.json';
/** Holdout share: hash % HOLDOUT_MOD === 0 (20%). */
const HOLDOUT_MOD = 5;

export function hashText(text) {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
	return h;
}
export const splitOf = (q) => (hashText(q) % HOLDOUT_MOD === 0 ? 'holdout' : 'tune');

export function loadCases() {
	const all = [];
	for (const c of vocabCases) all.push({ src: 'vocab', ...c });
	if (existsSync(FEEDBACK))
		for (const c of JSON.parse(readFileSync(FEEDBACK, 'utf8'))) {
			// Feedback places can come from runtime lookups (school, POI, anchor) the parser alone
			// cannot see; test/geoCanvas.feedback.cases.test.js checks them on the full path.
			// "prefer" is display only. So the eval scores the rest.
			const { places, stances = {}, ...rest } = c;
			const exclude = Object.entries(stances).filter(([, v]) => v === 'exclude');
			all.push({ src: 'feedback', ...rest, stances: Object.fromEntries(exclude) });
		}
	// Passing AI rephrasings (scripts/paraphrase-check.mjs), filters and dims only.
	if (existsSync(PARAPHRASES))
		for (const r of JSON.parse(readFileSync(PARAPHRASES, 'utf8')))
			if (r.status === 'pass')
				all.push({ src: 'feedback', q: r.q, filter: r.expect.filter || {}, dims: r.expect.dims });
	for (const [q, p] of sentences) all.push({ src: 'sentence', q, places: [p] });
	for (const [, q, places, labels] of useCases) all.push({ src: 'useCase', q, places, labels });
	return all;
}

/** One item per filter part, a range end each on its own (`price.max=300000`). */
const filterItems = (filter) => filterEntries(filter).map(([k, v]) => `${k}=${JSON.stringify(v)}`);

/** Items (strings) of the groups a case asserts, from the live chips. Same reads as the case tests. */
function actualItems(c, live, all) {
	const places = live.filter((x) => x.kind === 'place').map((x) => x.geo.path);
	const filter = mergeFilter({}, ...live.map((x) => x.dimension?.filter));
	if (c.src === 'vocab') {
		delete filter.sort;
		delete filter.order;
	}
	return {
		place: places,
		filter: filterItems(filter),
		label: live.filter((x) => x.kind !== 'place').map((x) => x.label),
		metric: live.filter((x) => x.metric).map((x) => x.metric.key),
		why: all.filter((x) => x.why).map((x) => x.why),
		stance: all.filter((x) => x.stance && x.geo).map((x) => `${x.geo.path}:${x.stance}`),
		dim: live
			.filter((x) => x.dimension)
			.map((x) => (c.src === 'feedback' ? x.dimension.type : x.dimension.value)),
	};
}

function expectedItems(c) {
	const e = {};
	if (c.places) e.place = c.places;
	if (c.filter) e.filter = filterItems(c.filter);
	if (c.labels) e.label = c.labels;
	if (c.metrics) e.metric = c.metrics;
	if (c.dims) e.dim = c.dims;
	if (c.why) e.why = c.why;
	if (c.stances) e.stance = Object.entries(c.stances).map(([p, v]) => `${p}:${v}`);
	return e;
}

/** Presence-only groups: recall counts, precision does not (the case does not list every metric). */
const PRESENCE = new Set(['metric', 'dim', 'why', 'stance']);

/** An ambiguous place: the parser returned a close choice (chip.choices) instead of guessing. */
const isAmbiguous = (live) => live.some((x) => x.kind === 'place' && x.choices?.length > 1);

const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const ratio = (n, d) => (d ? Math.round((n / d) * 10000) / 10000 : null);
const pct = (arr, p) => {
	const s = [...arr].sort((a, b) => a - b);
	return s.length
		? Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 1000) / 1000
		: 0;
};

function newBucket() {
	return {
		cases: 0,
		exact: 0,
		fields: {},
		place: { right: 0, wrong: 0, missed: 0 },
		fpCases: 0,
		precisionCases: 0,
		ambiguous: 0,
		withPlace: 0,
		levels: { exact: 0, fuzzy: 0, guessed: 0 },
		sources: { regex: 0, alias: 0, fuzzy: 0, pos: 0 },
	};
}

function addField(b, field, tp, fp, fn) {
	const f = (b.fields[field] ||= { tp: 0, fp: 0, fn: 0 });
	f.tp += tp;
	f.fp += fp;
	f.fn += fn;
}

/** Score one case into a bucket; returns { exact, failures }. */
function scoreCase(b, c, live, all) {
	const exp = expectedItems(c);
	const act = actualItems(c, live, all);
	let exact = true;
	let fp = false;
	let precise = false;
	for (const [group, want] of Object.entries(exp)) {
		const got = act[group];
		const wantSet = new Set(want);
		const gotSet = new Set(got);
		const tps = want.filter((w) => gotSet.has(w));
		const fns = want.filter((w) => !gotSet.has(w));
		const fps = PRESENCE.has(group) ? [] : got.filter((g) => !wantSet.has(g));
		if (fns.length || fps.length) exact = false;
		if (!PRESENCE.has(group)) precise = true;
		if (fps.length) fp = true;
		// filter is scored per key (price.max, bed.min…), the rest per group
		const fieldOf = (item) => (group === 'filter' ? `filter.${item.split('=')[0]}` : group);
		for (const i of tps) addField(b, fieldOf(i), 1, 0, 0);
		for (const i of fns) addField(b, fieldOf(i), 0, 0, 1);
		for (const i of fps) addField(b, fieldOf(i), 0, 1, 0);
	}
	if (exp.place) {
		if (same(exp.place, act.place)) b.place.right++;
		else if (exp.place.length && !act.place.length) b.place.missed++;
		else b.place.wrong++;
	}
	b.cases++;
	if (exact) b.exact++;
	if (precise) b.precisionCases++;
	if (fp) b.fpCases++;
	if (live.some((x) => x.kind === 'place')) {
		b.withPlace++;
		if (isAmbiguous(live)) b.ambiguous++;
	}
	for (const x of live) {
		b.levels[x.level] = (b.levels[x.level] || 0) + 1;
		b.sources[x.source] = (b.sources[x.source] || 0) + 1;
	}
	return exact;
}

function summarize(b) {
	const fields = {};
	for (const [name, f] of Object.entries(b.fields).sort(([a], [z]) => a.localeCompare(z))) {
		fields[name] = {
			precision: PRESENCE.has(name) ? null : ratio(f.tp, f.tp + f.fp),
			recall: ratio(f.tp, f.tp + f.fn),
			tp: f.tp,
			fp: f.fp,
			fn: f.fn,
		};
	}
	return {
		cases: b.cases,
		exact: ratio(b.exact, b.cases),
		place: {
			...b.place,
			rightRate: ratio(b.place.right, b.place.right + b.place.wrong + b.place.missed),
		},
		falsePositiveRate: ratio(b.fpCases, b.precisionCases),
		ambiguityRate: ratio(b.ambiguous, b.withPlace),
		ambiguousCases: b.ambiguous,
		guessedRate: ratio(
			b.levels.guessed,
			Object.values(b.levels).reduce((a, n) => a + n, 0),
		),
		levels: b.levels,
		sources: b.sources,
		fields,
	};
}

export async function runEval() {
	const index = await loadIndex();
	const cases = loadCases();
	const buckets = { all: newBucket(), tune: newBucket(), holdout: newBucket() };
	const failures = { tune: [] };
	const ambiguous = [];
	const times = [];
	const reply = { cases: 0, valid: 0, keys: {} };
	const parse = (q) => extractQuery(q, null, index);
	for (const c of cases) parse(c.q); // warm-up pass
	for (const c of cases) {
		const t0 = performance.now();
		const parsed = parse(c.q);
		times.push(performance.now() - t0);
		const live = parsed.chips.filter((x) => !x.supersededBy);
		const split = splitOf(c.q);
		if (isAmbiguous(live)) ambiguous.push(c.q);
		// Reply coverage: 1-3 non-empty sentences, no leftover slot, per case.
		const r = buildReply(parsed, c.q, {
			resultCount: live.some((x) => x.kind === 'place') ? 1 : 0,
		});
		reply.cases++;
		if (
			r.sentences.length >= 1 &&
			r.sentences.length <= 3 &&
			r.sentences.every((t) => t.trim() && !/[{}]/.test(t))
		)
			reply.valid++;
		for (const k of r.keys) reply.keys[k] = (reply.keys[k] || 0) + 1;
		scoreCase(buckets.all, c, live, parsed.chips);
		// Holdout failures are counted but never listed: nobody tunes against them.
		if (!scoreCase(buckets[split], c, live, parsed.chips) && split === 'tune')
			failures.tune.push(c.q);
	}
	return {
		version: 1,
		split: `hash(q) % ${HOLDOUT_MOD} === 0 is holdout`,
		all: summarize(buckets.all),
		tune: summarize(buckets.tune),
		holdout: summarize(buckets.holdout),
		latencyMs: { p50: pct(times, 0.5), p95: pct(times, 0.95), n: times.length },
		reply: {
			...reply,
			keysHit: Object.keys(reply.keys).length,
			keysTotal: Object.keys(REPLY_TEMPLATES).length,
		},
		tuneFailures: failures.tune,
		ambiguousQueries: ambiguous,
	};
}

/** Guarded metrics of one split: higher is better, except where `lowerIsBetter`. */
function guarded(s) {
	const m = {
		exact: [s.exact, false],
		'place.rightRate': [s.place.rightRate, false],
		falsePositiveRate: [s.falsePositiveRate, true],
		ambiguityRate: [s.ambiguityRate, true],
		guessedRate: [s.guessedRate, true],
	};
	for (const [k, f] of Object.entries(s.fields)) {
		if (f.precision != null) m[`${k}.precision`] = [f.precision, false];
		m[`${k}.recall`] = [f.recall, false];
	}
	return m;
}

/** Drops of a run vs the baseline that exceed the margin (holdout is small: it gets double). */
export function compareRuns(run, base, margin = 0.005) {
	const drops = [];
	for (const split of ['all', 'tune', 'holdout']) {
		const m = split === 'holdout' ? margin * 2 : margin;
		const cur = guarded(run[split]);
		for (const [name, [was, lower]] of Object.entries(guarded(base[split]))) {
			const now = cur[name]?.[0];
			if (was == null) continue;
			const worse = now == null ? true : lower ? now - was > m : was - now > m;
			if (worse) drops.push({ split, metric: name, was, now: now ?? null });
		}
	}
	return drops;
}

function arg(name, fallback) {
	const i = process.argv.indexOf(name);
	return i < 0 ? fallback : process.argv[i + 1];
}

function print(run) {
	for (const s of ['all', 'tune', 'holdout']) {
		const r = run[s];
		console.log(
			`${s.padEnd(8)} cases ${r.cases}  exact ${r.exact}  place right ${r.place.right} wrong ${r.place.wrong} missed ${r.place.missed}  fp ${r.falsePositiveRate}  ambiguity ${r.ambiguityRate} (${r.ambiguousCases})  chips exact ${r.levels.exact} fuzzy ${r.levels.fuzzy} guessed ${r.levels.guessed}`,
		);
	}
	for (const [k, f] of Object.entries(run.all.fields))
		console.log(`  ${k.padEnd(28)} P ${f.precision ?? '-'}  R ${f.recall}`);
	console.log(
		`latency ms  p50 ${run.latencyMs.p50}  p95 ${run.latencyMs.p95}  (n ${run.latencyMs.n})`,
	);
	console.log(
		`reply: ${run.reply.valid}/${run.reply.cases} cases valid, case keys hit by the eval set ${run.reply.keysHit}/${run.reply.keysTotal}`,
	);
	console.log(`tune failures: ${run.tuneFailures.length}`);
	if (process.argv.includes('--tune-failures')) console.log(run.tuneFailures.join('\n'));
	if (process.argv.includes('--ambiguous')) console.log(run.ambiguousQueries.join('\n'));
}

async function main() {
	const run = await runEval();
	const out = arg('--out', OUT);
	mkdirSync(path.dirname(out), { recursive: true });
	writeFileSync(out, JSON.stringify(run, null, '\t') + '\n');
	print(run);
	console.log(`wrote ${out}`);
	if (process.argv.includes('--write-baseline')) {
		const { tuneFailures, ambiguousQueries, latencyMs, reply, ...base } = run;
		writeFileSync(BASELINE, JSON.stringify({ ...base, latencyMs }, null, '\t') + '\n');
		console.log(`wrote ${BASELINE}`);
	}
	if (process.argv.includes('--compare')) {
		const base = JSON.parse(readFileSync(BASELINE, 'utf8'));
		const drops = compareRuns(run, base, Number(arg('--margin', 0.005)));
		for (const d of drops) console.log(`DROP ${d.split} ${d.metric}: ${d.was} -> ${d.now}`);
		if (run.latencyMs.p95 > base.latencyMs.p95 * 3 + 1)
			console.log(
				`note: p95 ${run.latencyMs.p95} ms vs baseline ${base.latencyMs.p95} ms (not failing)`,
			);
		if (drops.length) process.exit(1);
		console.log('compare ok');
	}
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
