import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { buildReply, describeFilters, joinList, hashQuery } from '../helpers/geoCanvas/reply.ts';
import { REPLY_TEMPLATES, REPLY_SLOTS } from '../data/comps/geoReplyTemplates.js';
import { loadCases } from '../scripts/geo-eval.mjs';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});
const parse = (q) => extractQuery(q, null, index);
const reply = (q, outcome) => buildReply(parse(q), q, outcome);

// A place chip the canvas adds at run time (the user's city) when the query names none.
const runtimeChip = {
	id: 'place:user:0',
	kind: 'place',
	label: 'Austin, TX',
	original: '',
	start: 0,
	end: 0,
	source: 'alias',
	level: 'exact',
	geo: { name: 'Austin', state: 'TX', type: 'city', path: 'tx/austin' },
};

// One query (and outcome) per case key: every key must be reachable.
const CASES = {
	resultFew: () => {
		const p = parse('houses in austin and dallas');
		return buildReply(p, 'houses in austin and dallas', { resultCount: 1 });
	},
	place: () => reply('homes in austin'),
	placeFilters: () => reply('austin under 500k 3 bed'),
	multi: () => reply('houses in austin and dallas'),
	compare: () => reply('austin vs dallas'),
	exclude: () => reply('homes in san jose not san mateo'),
	change: () => reply("austin let's change to dallas"),
	poi: () => reply('homes near a starbucks in austin'),
	school: () => reply('elementary school near austin'),
	travel: () => reply('farmhouse in the country within an hour of austin'),
	midpoint: () => reply('halfway between san jose and sf'),
	nearMe: () => reply('homes near me'),
	filtersOnly: () => {
		const p = parse('3 bed under 500k');
		p.chips.push(runtimeChip);
		return buildReply(p, '3 bed under 500k');
	},
	metric: () => reply('median home price in boise'),
	ranking: () => reply('best places to retire in florida'),
	geoType: () => reply('cities in texas'),
	fuzzy: () => reply('homes in austn'),
	ambiguous: () => reply('homes in columbus'),
	guessed: () => {
		const p = parse('homes in austin');
		const c = p.chips.find((x) => x.kind === 'place');
		c.level = 'guessed';
		return buildReply(p, 'homes in austin');
	},
	superseded: () => reply('homes in austin then dallas'),
	unsupported: () => reply('ranch style house in plano'),
	conflict: () => {
		const p = parse('austin under 500k');
		p.chips.push({
			id: 'x',
			kind: 'dimension',
			label: 'Price ≥ $900K',
			original: '900k',
			start: 0,
			end: 0,
			source: 'regex',
			level: 'exact',
			dimension: { type: 'range', label: 'x', value: '', filter: { price: { min: 900000 } } },
		});
		return buildReply(p, 'austin under 500k');
	},
	locationDenied: () => reply('homes near me', { userGeoDenied: true }),
	resultMany: () => reply('austin vs dallas', { resultCount: 4 }),
	resultNone: () => reply('homes in austin', { resultCount: 0 }),
	nlpFailed: () => reply('homes in austin', { nlpFailed: true }),
	empty: () => buildReply(null, '   '),
	nothing: () => reply('mortgage payment calculator'),
	chat: () => reply('hello there'),
	needPlace: () => reply('rowhome under 300k'),
	needLocation: () => reply('3 bed near a gym'),
	needCity: () => reply('3 bed near a gym in texas', { needCity: true }),
	unknownPlace: () => {
		const p = parse('homes in austin');
		delete p.chips.find((c) => c.kind === 'place').geo;
		return buildReply(p, 'homes in austin', { resultCount: 0 });
	},
	geoLoading: () => reply('homes in austin', { geoReady: false }),
	network: () => reply('homes in austin', { error: 'network' }),
	translate: () => reply('homes in austin', { error: 'translate' }),
	offlineCached: () => reply('homes in austin', { online: false }),
	offlineEmpty: () => reply('homes in austin', { online: false, geoReady: false }),
};

test('every template key has a case, and every case key a template', () => {
	assert.deepEqual(Object.keys(CASES).sort(), Object.keys(REPLY_TEMPLATES).sort());
});

for (const [key, run] of Object.entries(CASES)) {
	test(`case ${key}: reply uses it`, () => {
		const r = run();
		assert.ok(r.keys.includes(key), `${key} not in ${r.keys.join(',')}: ${r.sentences.join(' ')}`);
	});
}

test('templates: 2-3 wordings, one sentence each, known slots only', () => {
	const roles = new Set(['opener', 'reason', 'next', 'error', 'offline']);
	for (const [key, t] of Object.entries(REPLY_TEMPLATES)) {
		assert.ok(roles.has(t.role), `${key} role`);
		assert.ok(['info', 'warn', 'error'].includes(t.tone), `${key} tone`);
		assert.ok(t.lines.length >= 2 && t.lines.length <= 3, `${key} has ${t.lines.length} lines`);
		for (const line of t.lines) {
			for (const [, slot] of line.matchAll(/\{(\w+)\}/g)) {
				assert.ok(REPLY_SLOTS.includes(slot), `${key}: unknown slot ${slot}`);
			}
			assert.ok(/[.!?"]$/.test(line), `${key}: no end mark: ${line}`);
			assert.ok(!/[.!?]["']?\s+[A-Z]/.test(line), `${key}: more than one sentence: ${line}`);
			// One style: contractions.
			assert.ok(
				!/\b(I am|I will|I have not|could not|do not|did not|does not|is not|are not|cannot|have not|was not|there is no)\b/i.test(
					line,
				),
				`${key}: spell out a contraction: ${line}`,
			);
		}
	}
});

test('no reply leaves a {slot} or an empty sentence behind', () => {
	for (const run of Object.values(CASES)) {
		for (const s of run().sentences) {
			assert.ok(!/[{}]/.test(s), s);
			assert.ok(s.trim().length > 8, s);
			assert.ok(!/\s{2,}|\(\)|""/.test(s), s);
		}
	}
});

test('every eval case reads as 1-3 sentences, online and offline, and is deterministic', () => {
	for (const c of loadCases()) {
		const p = parse(c.q);
		const a = buildReply(p, c.q, { resultCount: 1 });
		const b = buildReply(p, c.q, { resultCount: 1 });
		assert.deepEqual(a, b, c.q);
		assert.ok(a.sentences.length >= 1 && a.sentences.length <= 3, c.q);
		for (const s of a.sentences) {
			assert.ok(s.trim().length > 8 && !/[{}]/.test(s), `${c.q} -> ${s}`);
		}
		const off = buildReply(p, c.q, { resultCount: 1, online: false });
		assert.ok(off.sentences.length <= 3, c.q);
		assert.equal(off.keys.at(-1), 'offlineCached', c.q);
		assert.equal(off.tone === 'info', false, c.q);
	}
});

test('wording follows the query, not the clock', () => {
	assert.equal(hashQuery('austin'), hashQuery('austin'));
	const seen = new Set();
	for (const q of ['a', 'bb', 'ccc', 'dddd', 'eeeee', 'ffffff', 'ggggggg', 'hhhhhhhh']) {
		seen.add(buildReply(null, q).sentences[0]);
	}
	assert.ok(seen.size > 1, 'wordings vary across queries');
});

test('tones: info, warn and error', () => {
	assert.equal(CASES.place().tone, 'info');
	assert.equal(CASES.ambiguous().tone, 'warn');
	assert.equal(CASES.offlineCached().tone, 'warn');
	assert.equal(CASES.network().tone, 'error');
});

test('offline: an error that is just no connection says so; the note is last', () => {
	const r = reply('homes in austin', { online: false, error: 'network' });
	assert.ok(!r.keys.includes('network'));
	assert.equal(r.keys.at(-1), 'offlineCached');
	assert.match(r.sentences.at(-1), /offline|connection/i);
	assert.match(r.sentences.at(-1), /links/i);
});

test('the reason carries "because you said": the typed word and the fix', () => {
	const r = reply('homes in austn');
	assert.ok(r.sentences.join(' ').includes('austn'));
});

test('describeFilters and joinList read naturally', () => {
	assert.equal(joinList(['a']), 'a');
	assert.equal(joinList(['a', 'b', 'c']), 'a, b and c');
	const live = parse('3 bed 2 bath townhouse for rent under 2500 in austin').chips;
	assert.equal(describeFilters(live), '3+ bed, 2+ bath townhouses under $2.5K for rent');
	assert.equal(describeFilters(parse('condos over 300k in miami').chips), 'condos over $300K');
	assert.equal(describeFilters(parse('homes in austin').chips), '');
});

test('replies stay tidy: no place name more than twice, no "…", no ", so" twice', () => {
	const check = (p, q, outcome) => {
		const text = buildReply(p, q, outcome).sentences.join(' ');
		assert.ok(!text.includes('…'), `${q} -> ${text}`);
		assert.ok((text.match(/, so\b/g) || []).length <= 1, `${q} -> ${text}`);
		for (const c of p.chips.filter((x) => x.kind === 'place' && x.geo)) {
			const label = c.geo.type === 'state' ? c.geo.name : `${c.geo.name}, ${c.geo.state}`;
			assert.ok(text.split(label).length - 1 <= 2, `${q} -> ${text}`);
		}
	};
	for (const c of loadCases()) {
		const p = parse(c.q);
		for (const outcome of [{ resultCount: 1 }, { resultCount: 0 }, { online: false }, {}]) {
			check(p, c.q, outcome);
		}
	}
});

test('ambiguous: names the other place, never repeats the pick; skipped without one', () => {
	const r = reply('homes in columbus');
	const reason = r.sentences[1];
	assert.ok(!reason.includes('Columbus, OH'), reason);
	assert.ok(reason.includes('Columbus, GA'), reason);
});

test('superseded place is the opener job, not the reason', () => {
	assert.ok(!reply("austin let's change to dallas").keys.includes('superseded'));
});

test('poi names are short and clean, else "places"', () => {
	const t = reply('moving for work in 2 months to raleigh').sentences.join(' ');
	assert.ok(!/2 months/.test(t), t);
});

test('segments: text joins to the sentence; every link maps to a real chip', () => {
	for (const c of loadCases()) {
		const p = parse(c.q);
		const ids = new Set(p.chips.map((x) => x.id));
		for (const outcome of [{ resultCount: 1 }, { online: false }]) {
			const r = buildReply(p, c.q, outcome);
			assert.equal(r.segments.length, r.sentences.length);
			r.segments.forEach((segs, i) => {
				assert.equal(segs.map((x) => x.text).join(''), r.sentences[i], c.q);
				for (const seg of segs) {
					assert.ok(seg.text, `${c.q}: empty segment`);
					if (seg.chipId) {
						assert.ok(ids.has(seg.chipId), `${c.q}: unknown chip ${seg.chipId}`);
						assert.ok(['place', 'filter', 'poi', 'metric', 'choice'].includes(seg.kind), c.q);
					}
				}
			});
		}
	}
});

test('segments: place, filters and the other choice are links', () => {
	const kinds = (q, outcome) =>
		new Set(
			reply(q, outcome)
				.segments.flat()
				.filter((s) => s.chipId)
				.map((s) => s.kind),
		);
	assert.ok(kinds('austin under 500k 3 bed').has('place'));
	assert.ok(kinds('austin under 500k 3 bed').has('filter'));
	assert.ok(kinds('homes in columbus').has('choice'));
	const alt = reply('homes in columbus')
		.segments.flat()
		.find((s) => s.kind === 'choice');
	assert.ok(alt.geoPath && alt.text.includes('GA'));
	assert.ok(kinds('homes near a starbucks in austin').has('poi'));
	assert.ok(kinds('median home price in boise').has('metric'));
});

test('poi reply: "homes around them" opens the same POI search as the POI name', () => {
	const segs = reply('homes near a starbucks in austin').segments.flat();
	const poi = segs.filter((s) => s.kind === 'poi');
	// The POI name plus the linked words ("here are homes around them" / "homes close to").
	assert.equal(poi.length, 2, JSON.stringify(segs));
	assert.equal(poi[0].chipId, poi[1].chipId);
	assert.ok(poi.some((s) => /homes/.test(s.text)));
	assert.ok(!segs.some((s) => s.text.includes('[[')));
});

test('templates: [[words:slot]] names a known slot', () => {
	for (const [key, t] of Object.entries(REPLY_TEMPLATES))
		for (const line of t.lines)
			for (const [, slot] of line.matchAll(/\[\[[^\]]+:(\w+)\]\]/g))
				assert.ok(REPLY_SLOTS.includes(slot), `${key}: unknown link slot ${slot}`);
});

test('errors and offline notes have no links', () => {
	assert.ok(
		!CASES.offlineCached()
			.segments.at(-1)
			.some((s) => s.chipId),
	);
	assert.ok(
		!CASES.network()
			.segments.flat()
			.some((s) => s.chipId),
	);
});
