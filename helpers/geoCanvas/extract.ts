/**
 * Raw query → structured interpretation (keywords, places, metrics, dimensions, corrections).
 * Pure and synchronous: the NLP worker only adds part-of-speech tags; without them (worker failed or
 * still loading) the rules still work. The raw text is never changed: every chip keeps its span.
 */
import {
	METRICS,
	DIMENSIONS,
	INTENTS,
	WANT_CUES,
	PLACE_GUARDS,
	RANGE_WORDS,
	RANGE_UNITS,
	NUMBER_CUES,
	TRAVEL_CUES,
	PRICE_CUES,
	ACRE_FRACTIONS,
	STOP_WORDS,
	PLAIN_PHRASES,
	WORD_NUMBERS,
} from '../../data/comps/geoCanvasVocab.js';
import { GEO_ALIASES, NAME_SHORT_FORMS } from '../../data/comps/geoAliases.js';
import { filterEntries } from '../filter';
import type { Range } from '../filterFormat';
import { titleCase } from '../geo.js';
import { parseSchoolQuery } from '../schoolSearch';
import { proximityHits } from './proximity';
import { alt } from './regex';
import { CLAUSE } from './spans';
import { editDistance } from '../editDistance';
import { parsePoiQuery, poiLabel, travelMatch, type PoiQuery } from '../poiSearch';
import {
	searchGeoCandidatesByWords,
	pickGeoMentions,
	NOISE_BOOST,
	type GeoCandidate,
	type GeoIndex,
	type GeoItem,
	type GeoMention,
	type MentionWord,
} from '../geoQuery';

/** `neg`: winkNLP marks the token as inside a negation ("not dallas", "dont like austin"). */
/** `mood`: winkNLP sentiment of the token's clause (−1 … 1), see `clauseSpans`. */
export type Tag = {
	start: number;
	end: number;
	pos: string;
	lemma: string;
	neg?: boolean;
	mood?: number;
};
export type Metric = (typeof METRICS)[number];
export type Dimension = {
	type: string;
	label: string;
	value: string;
	filter?: Record<string, unknown>;
	/** Intent filter built per matched geo (see INTENTS in geoCanvasVocab.js). */
	derive?: 'belowMedian' | 'aboveMedian' | 'nearCenter' | 'awayFromCenter' | 'userLocation';
	/** Parsed POI search (type 'poi'): the canvas runs it as is. */
	poi?: PoiQuery;
	/** Search radius in miles around the place center (type 'radius': "within an hour of Austin"). */
	miles?: number;
	/** Upstream field the /property URL cannot carry yet. */
	needs?: string;
};
export type ChipKind = 'place' | 'metric' | 'dimension';
/** How a chip was found: a pattern rule, a vocabulary / geo name or alias, a spell fix, or leftover words. */
export type ChipSource = 'regex' | 'alias' | 'fuzzy' | 'pos';
/** How sure we are: as typed, spell-corrected, or a guess (leftover words, or an unresolved close pick). */
export type ChipLevel = 'exact' | 'fuzzy' | 'guessed';
/**
 * Conflict types and the `why` each leaves on the chip that lost (or, for overlapping spans, won).
 * Priority, first match wins: overlap > negation > compare > change-of-mind > contrast >
 * later mention / later filter. A typo is not a loss: the fixed chip says `fuzzy:typo`.
 */
export const WHY = {
	overlap: 'won:longer-phrase',
	negation: 'excluded:negation',
	compare: 'lost:compare',
	changeOfMind: 'superseded:change-of-mind',
	contrast: 'superseded:contrast',
	laterMention: 'superseded:later-mention',
	laterFilter: 'superseded:later-filter',
	typo: 'fuzzy:typo',
	ambiguous: 'ambiguous:close-candidates',
} as const;
/** Previous search and the user's place: optional input, so the parser stays pure. */
export type GeoContext = { user?: GeoItem | null; previous?: GeoItem[] };
export type Chip = {
	id: string;
	kind: ChipKind;
	/** Normalized, corrected text shown on the bench line. */
	label: string;
	/** Raw text it came from (start..end in the raw query). */
	original: string;
	start: number;
	end: number;
	source: ChipSource;
	level: ChipLevel;
	/** Why this chip lost or was superseded (see WHY). */
	why?: string;
	/** Close same-name places the signals could not split ("Springfield, IL" / "Springfield, MO"), picked one first. */
	choices?: GeoItem[];
	metric?: Metric;
	dimension?: Dimension;
	/** A place resolved in the geo index (label is its display name). */
	geo?: GeoItem;
	/** Every raw span that named this place ("tx", "austin", "texas"), primary first. */
	spans?: [number, number][];
	/** A later chip replaced this one (the query streams: the latest place / filter wins). */
	supersededBy?: string;
	/** Place intent at its latest mention: "not X" → exclude, "prefer X" / "back to X" → prefer. */
	stance?: 'exclude' | 'prefer';
};
/** A chip while the parser builds it: `source` is set in one pass at the end. */
type Draft = Omit<Chip, 'source'> & { source?: ChipSource };
export type Correction = { original: string; corrected: string; start: number; end: number };
export type Parsed = {
	rawQuery: string;
	normalizedQuery: string;
	chips: Chip[];
	keywords: string[];
	entities: { type: 'place'; value: string; matched: boolean }[];
	dimensions: Dimension[];
	metrics: { key: string; label: string; field: string | null }[];
	intent: { type: string; value: string } | null;
	corrections: Correction[];
};

type Word = {
	text: string;
	norm: string;
	start: number;
	end: number;
	pos: string;
	lemma: string;
	neg: boolean;
	mood: number;
};

const STOP = new Set(STOP_WORDS);
const PLACE_PREPS = new Set(PLACE_GUARDS.PLACE_PREPS);
const COMMON_WORD_PLACES = new Set(PLACE_GUARDS.COMMON_WORD_PLACES);
const PERSON_BEFORE = new Set(PLACE_GUARDS.PERSON_BEFORE);
const PERSON_AFTER = new Set(PLACE_GUARDS.PERSON_AFTER);
/** A one-word lowercase town smaller than this needs a cue too ("sausalito" alone is too vague). */
const SMALL_TOWN = 50_000;
/** Score that removes a candidate outright (not shown, not struck). */
const NOISE = NOISE_BOOST;
// Part-of-speech tags that are never a keyword or a place (winkNLP universal tags).
const SKIP_POS = new Set([
	'VERB',
	'AUX',
	'ADV',
	'PRON',
	'DET',
	'ADP',
	'CCONJ',
	'SCONJ',
	'PART',
	'INTJ',
	'SYM',
	'PUNCT',
]);

type Entry = { words: string[]; metric?: Metric; dimension?: Dimension };
// Every vocabulary phrase as a word list, longest first, so "home value" wins over "home".
const ENTRIES: Entry[] = [
	...METRICS.flatMap((metric) => metric.words.map((p) => ({ words: p.split(' '), metric }))),
	...DIMENSIONS.flatMap(({ words, ...dimension }) =>
		words.map((p) => ({ words: p.split(' '), dimension: dimension as Dimension })),
	),
	...INTENTS.flatMap(({ words, ...intent }) =>
		words.map((p) => ({
			words: p.split(' '),
			dimension: { type: 'intent', ...intent } as Dimension,
		})),
	),
].sort((a, b) => b.words.length - a.words.length);
const INTENT_MULTIGEN = ENTRIES.find((e) => e.dimension?.value === 'multiGen')!.dimension!;
const INTENT_NEAR_ME = ENTRIES.find((e) => e.dimension?.value === 'nearMe')!.dimension!;
const STATUS_RENTAL = ENTRIES.find((e) => e.dimension?.value === 'rental')!.dimension!;
const VOCAB = new Set(ENTRIES.flatMap((e) => e.words));
/** Entries by first word (longest first), so a word checks only the phrases it can start. */
const ENTRY_BY_FIRST = new Map<string, typeof ENTRIES>();
for (const e of ENTRIES) {
	const list = ENTRY_BY_FIRST.get(e.words[0]) || [];
	list.push(e);
	ENTRY_BY_FIRST.set(e.words[0], list);
}
// One-word range cues ("between", "from", "under"): a town by that name needs a place cue.
const RANGE_WORD_SET = new Set(
	Object.values(RANGE_WORDS)
		.flat()
		.filter((p) => !p.includes(' ')),
);
// Range and unit words are known words too: never "corrected" ("under" must not become "owner").
const KNOWN = new Set([
	...VOCAB,
	...PLAIN_PHRASES.flatMap((p) => p.split(' ')),
	...Object.values(RANGE_WORDS)
		.flat()
		.flatMap((p) => p.split(' ')),
	...Object.values(RANGE_UNITS).flat(),
	...Object.values(NUMBER_CUES).flat(),
	...[...PRICE_CUES.loan, ...PRICE_CUES.income, ...PRICE_CUES.afford].flatMap((p) => p.split(' ')),
	'million',
	'mil',
	'thousand',
	'grand',
	'half',
	'month',
	'monthly',
	'around',
	'roughly',
	'approximately',
]);
type CueKey = keyof typeof NUMBER_CUES;
const CUE = Object.fromEntries(
	Object.entries(NUMBER_CUES).map(([k, v]) => [k, new Set(v)]),
) as Record<CueKey, Set<string>>;
const ACRE_SQFT = 43560;
const DOWN_PHRASES = PRICE_CUES.down.map((p) => p.split(' ')).sort((a, b) => b.length - a.length);
const APPROVED_PHRASES = PRICE_CUES.approved.map((p) => p.split(' '));
const byLength = (list: string[]) =>
	list.map((p) => p.split(' ')).sort((a, b) => b.length - a.length);
const INCOME_PHRASES = byLength(PRICE_CUES.income);
const LOAN_PHRASES = byLength(PRICE_CUES.loan);
const bound = (side: 'min' | 'max') => (side === 'max' ? '≤' : '≥');
const RANGE_PHRASES = (['max', 'min'] as const)
	.flatMap((side) => RANGE_WORDS[side].map((p) => ({ side, words: p.split(' ') })))
	.sort((a, b) => b.words.length - a.words.length);

// Short words are too often real words to "fix" ("last" is not "least").
const allowed = (word: string) => (word.length >= 7 ? 2 : word.length >= 5 ? 1 : 0);

/**
 * Best correction for an unknown word: the closest vocabulary word, else the closest geo name word
 * (ties → bigger place). Returns null when nothing is close enough.
 */
export function correctWord(word: string, geoWords?: Map<string, number>): string | null {
	const memo = memoFor(geoWords);
	if (memo.has(word)) return memo.get(word)!;
	const fixed = closestWord(word, geoWords);
	memo.set(word, fixed);
	return fixed;
}

// One memo per geo vocabulary (a new index brings a new map, so old answers drop with it).
const memos = new WeakMap<object, Map<string, string | null>>();
const NO_GEO = {};
function memoFor(geoWords?: Map<string, number>) {
	const key = geoWords || NO_GEO;
	let memo = memos.get(key);
	if (!memo) memos.set(key, (memo = new Map()));
	return memo;
}

// Unit and range words fix with one edit from 4 letters ("undr", "rnet", "bedrom", "bedrms").
const UNIT_WORDS = [
	...new Set([
		...Object.values(RANGE_UNITS).flat(),
		...Object.values(RANGE_WORDS)
			.flat()
			.flatMap((p) => p.split(' ')),
		'rent',
	]),
].filter((u) => u.length >= 4);
function unitWord(word: string): string | null {
	if (word.length < 4) return null;
	const max = word.length >= 6 ? 2 : 1;
	let best: string | null = null;
	let bestD = max + 1;
	for (const u of UNIT_WORDS) {
		if (u[0] !== word[0]) continue;
		const d = editDistance(word, u, max);
		if (d < bestD) [best, bestD] = [u, d];
	}
	return best;
}

function closestWord(word: string, geoWords?: Map<string, number>): string | null {
	const max = allowed(word);
	if (!max) return null;
	let best: string | null = null;
	let bestD = max + 1;
	for (const v of VOCAB) {
		const d = editDistance(word, v, max);
		// On a tie, keep the ending ("districs" → "districts", not "district").
		const tie = d <= max && d === bestD && v.at(-1) === word.at(-1) && best?.at(-1) !== word.at(-1);
		if (d < bestD || tie) [best, bestD] = [v, d];
	}
	if (geoWords) {
		let bestPop = -1;
		for (const [g, pop] of geoWords) {
			if (g[0] !== word[0] && g[1] !== word[1]) continue;
			const d = editDistance(word, g, max);
			if (d < bestD || (d === bestD && best && !VOCAB.has(best) && pop > bestPop)) {
				[best, bestD, bestPop] = [g, d, pop];
			}
		}
	}
	return best;
}

function splitWords(raw: string, tags: Tag[] | null): Word[] {
	const words: Word[] = [];
	// Letters include accents ("José"). Numbers stay whole ("$400,000", "1.5m", "300k-500k"); words split on - . / _ ("bed2", "single-family").
	for (const m of raw.matchAll(
		/\$?\d[\d,]*(?:\.\d+)?[a-z0-9]*(?:-\$?\d[\d,]*(?:\.\d+)?[a-z]*)?|[a-z]+\d+[a-z]+|\p{L}+(?:['’]\p{L}+)*/giu,
	)) {
		const text = m[0].replace(/,+$/, '');
		const start = m.index!;
		const end = start + text.length;
		const tag = tags?.find((t) => t.start >= start && t.start < end);
		words.push({
			text,
			// Accents fold ("recámaras" → "recamaras", "José" → "jose").
			norm: text
				.toLowerCase()
				.normalize('NFD')
				.replace(/\p{M}|['’]/gu, ''),
			start,
			end,
			pos: tag?.pos || '',
			lemma: (tag?.lemma || '').toLowerCase(),
			neg: !!tag?.neg,
			mood: tag?.mood || 0,
		});
	}
	return words;
}

/**
 * Rewrite number phrases into the forms the filter step reads, one word per phrase:
 * "three beds" → "3", "3/2" → "3x2", "2 to 3" → "2-3", "300 to 400k" / "300-400k" → "300k-400k",
 * "$300k to $500k" → "300k-500k", "half a million" → "500k".
 */
function joinNumbers(raw: string, words: Word[]): Word[] {
	const out: Word[] = [];
	const suffix = (n: string) => /[km]$/.exec(n)?.[0] || '';
	const bare = (n: string) => n.replace(/^\$/, '');
	for (let i = 0; i < words.length; i++) {
		const w = { ...words[i] };
		const next = words[i + 1];
		const join = (j: number, norm: string) => {
			w.norm = norm;
			w.end = words[j].end;
			w.text = raw.slice(w.start, w.end);
			i = j;
		};
		const numWord =
			(WORD_NUMBERS as Record<string, string>)[w.norm] || (w.norm === 'single' ? '1' : '');
		// "two and a half baths" → "2.5"
		const half =
			words[i + 1]?.norm === 'and' && words[i + 2]?.norm === 'a' && words[i + 3]?.norm === 'half';
		if ((numWord || /^\d$/.test(w.norm)) && half && /^b/.test(words[i + 4]?.norm || '')) {
			join(i + 3, `${numWord || w.norm}.5`);
		} else if (numWord && next && /^b/.test(next.norm)) w.norm = numWord;
		const lo = bare(w.norm);
		const hiAt = next && /^(to|and)$/.test(next.norm) ? i + 2 : i + 1;
		const hi = words[hiAt] && bare(words[hiAt].norm);
		const gap = words[hiAt] && raw.slice(w.end, words[hiAt].start).trim();
		const milAt = /^an?$/.test(next?.norm || '') ? i + 2 : i + 1;
		const decade = /^([1-9]\d{2})s$/.exec(w.norm);
		if (w.norm === 'half' && /^mil/.test(words[milAt]?.norm || '')) {
			join(milAt, '500k');
		} else if (/^an?$/.test(w.norm) && /^(mil|million|thousand)$/.test(next?.norm || '')) {
			// "a million" → "1m", "a thousand" → "1k".
			join(i + 1, next.norm === 'thousand' ? '1k' : '1m');
		} else if (decade && words[i - 1]?.norm === 'the') {
			// "in the 300s" → "300000-399999".
			join(i, `${decade[1]}000-${+decade[1] + 99}999`);
		} else if (/^\d$/.test(lo) && /^\d$/.test(hi || '') && gap === '/') {
			join(hiAt, `${lo}x${hi}`);
		} else if (/^\d+$/.test(lo) && /^\d+[km]$/.test(hi || '') && (hiAt > i + 1 || gap === '-')) {
			// The low side shares the high side's suffix when it is smaller ("300 to 400k").
			if (+lo < parseFloat(hi!)) join(hiAt, `${lo}${suffix(hi!)}-${hi}`);
		} else if (/^\d+[km]$/.test(lo) && /^\d+[km]$/.test(hi || '') && hiAt > i + 1) {
			join(hiAt, `${lo}-${hi}`);
		} else if (
			/^\d$/.test(lo) &&
			/^\d$/.test(hi || '') &&
			hiAt > i + 1 &&
			/^b/.test(words[hiAt + 1]?.norm || '')
		) {
			join(hiAt, `${lo}-${hi}`);
		}
		out.push(w);
	}
	return out;
}

/** `500k` → 500000, `$1.2m` → 1200000, `3` → 3. */
export function parseAmount(text: string): number | null {
	const m = /^\$?(\d+(?:[.,]\d+)*)(k|m)?$/i.exec(text.replace(/,(?=\d{3}\b)/g, ''));
	if (!m) return null;
	const n = Number(m[1].replace(/,/g, ''));
	const mult = m[2]?.toLowerCase() === 'k' ? 1e3 : m[2]?.toLowerCase() === 'm' ? 1e6 : 1;
	return Number.isFinite(n) ? n * mult : null;
}

const PLEX_NAME = new RegExp(`^(?:${NUMBER_CUES.plexPrefix.join('|')})plex(?:es)?$`);
const PLEX_WORDS = new Set(NUMBER_CUES.plexUnit);
const MULTI_FAMILY = ENTRIES.find((e) => e.dimension?.value === 'multi_family')!.dimension!;
const MIDPOINT = new RegExp(`\\b(?:${alt(TRAVEL_CUES.midpoint)})\\b(?:\\s+(?:of|between))?`, 'i');
const BARE_FILLER = new Set(NUMBER_CUES.bareFiller);
const BARE_NOT_PRICE = new Set(NUMBER_CUES.bareNotPrice);
const CEILING = new Set(NUMBER_CUES.ceiling);
const BUY_MONTHLY = new Set(PRICE_CUES.buyMonthly);
const POSTFIX_MAX = new Set(['budget', 'max', 'maximum', 'tops', 'cap']);
const OR_LESS = new Set(['less', 'under', 'below', 'lower', 'cheaper']);
const MONTH = new Set(['month', 'monthly', 'mo', 'mon']);
const AROUND = new Set(['around', 'about', 'approximately', 'approx', 'roughly', 'near', 'circa']);
const SCALE: Record<string, number> = { million: 1e6, mil: 1e6, thousand: 1e3, grand: 1e3 };

const money = (n: number) =>
	n >= 1e6 ? `$${+(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${+(n / 1e3).toFixed(1)}K` : `$${n}`;

function matchAt(words: Word[], at: number, phrase: string[]) {
	for (let k = 0; k < phrase.length; k++) {
		const w = words[at + k];
		if (!w || (w.norm !== phrase[k] && w.lemma !== phrase[k])) return false;
	}
	return true;
}

/**
 * Bench chips worth sending: resolved places, whitelisted filters (a non-empty helpers/filter.ts
 * filter) and metrics with profile data. Modifiers ("near", "best", "city") stay in `chips` only,
 * where filter links still read them.
 */
/** True when the query names at least one resolved place; otherwise the canvas stays silent. */
export function hasSignal(parsed: Parsed) {
	return parsed.chips.some((c) => c.kind === 'place' && c.geo);
}

export function benchChips(parsed: Parsed) {
	return parsed.chips.filter((c) =>
		c.kind === 'place'
			? !!c.geo
			: c.kind === 'metric'
				? !!c.metric?.field
				: c.dimension?.type === 'intent' ||
					c.dimension?.type === 'school' ||
					c.dimension?.type === 'poi' ||
					c.dimension?.type === 'radius' ||
					c.dimension?.type === 'midpoint' ||
					Object.keys(c.dimension?.filter || {}).length > 0,
	);
}

// ---------- want score: how much the user wants a place / filter (clause-local cues) ----------

// A "don't want" cue directly before the chip (one non-number filler word at most: "not in austin").
const NEG_BEFORE = new RegExp(
	`\\b(?:${alt(WANT_CUES.NEG_BEFORE)})\\s+(?:(?:in|near|the|a|an|to|around|by)\\s+)?$`,
);
const PREFER_BEFORE = new RegExp(`\\b(?:${alt(WANT_CUES.PREFER_BEFORE)})\\s+(?:[a-z]+\\s+){0,3}$`);
const PREFER_AFTER = new RegExp(
	`^[\\s,]*(?:[a-z]+\\s+){0,2}?(?:${alt(WANT_CUES.PREFER_AFTER)})\\b`,
);
const NEG_VERB = new RegExp(
	`\\b(?:${alt(WANT_CUES.NEG_VERB)})\\s+(?:(?:${alt(WANT_CUES.NEG_GAP)})\\s+){0,6}$`,
);
// A change of mind is sentence-wide: it caps every earlier preference.
// A decision ("decided to buy in austin") works the same: the next place named is the pick.
const CHANGE_MIND = new RegExp(
	`\\b(?:${alt([...WANT_CUES.CHANGE_MIND, ...WANT_CUES.DECIDE_BEFORE])})\\b`,
	'g',
);
// "not too expensive" is not a complaint.
const NEG_AFTER = new RegExp(`(?<!\\bnot\\s)\\b(?:${alt(WANT_CUES.NEG_AFTER)})\\b`);
const NEG_WORD = /\b(?:not|no|never|dont|doesnt|didnt|wont|cant|isnt|arent)\b(?:\s+\S+){0,3}\s*$/;
/** winkNLP negation counts only when its "not" is close and no other chip sits in between. */
function negNear(
	before: string,
	offset: number,
	start: number,
	clear: (a: number, b: number) => boolean,
) {
	const m = NEG_WORD.exec(before);
	return !!m && clear(offset + m.index, start);
}
const CONTRAST = new RegExp(
	`(?<!\\b(?:anything|anywhere|all)\\s)\\b(?:${alt(WANT_CUES.CONTRAST)})\\b`,
	'g',
);
// "A is nicer than B": the gap between two places compares them (see WANT_CUES.COMPARE_*).
const COMPARE_THAN = /\b(?:than|as)\s*$/;
const COMPARE_WORSE = new RegExp(`\\b(?:${alt(WANT_CUES.COMPARE_WORSE)})\\b`);
const COMPARE_BEATS = new RegExp(
	`(?:^|\\s)(?:${alt(WANT_CUES.COMPARE_BEATS).replace('>', '>(?=\\s)')})\\s*$`,
);
// Sentiment fallback (winkNLP clause score) when no cue word decides: a clearly negative clause
// with no filter in it ("dallas feels sketchy") excludes its place; a clearly positive one prefers it.
const MOOD_NEG = -0.2;
const MOOD_POS = 0.3;
/** Words a list joins: both stay ("austin or dallas", "condo or townhouse", "dallas, or maybe houston"). */
const LISTED =
	/^[\s,]*(?:(?:or|and|vs|versus|&|\/|compared? (?:to|with)|plus|as well as|nor)(?:\s+(?:maybe|perhaps|possibly))?(?:\s+(?:a|an|the))?\b[\s,]*)?$/;

/**
 * Want score of the text span [start, end): −1 not wanted, 2 preferred, 1 neutral.
 * `lower` is the lowercased query without apostrophes (same length as raw).
 */
function wantOf(
	lower: string,
	start: number,
	end: number,
	negTag: boolean,
	clear: (from: number, to: number) => boolean,
	mood = 0,
) {
	let a = 0;
	let b = lower.length;
	for (const m of lower.matchAll(CLAUSE)) {
		if (m.index! + m[0].length <= start) a = m.index! + m[0].length;
		else if (m.index! >= end) {
			b = m.index!;
			break;
		}
	}
	const before = lower.slice(a, start);
	const after = lower.slice(end, b);
	// "i dont mind denver" / "wouldnt mind austin": a double negative is a yes.
	if (/\b(?:dont|do not|wouldnt|would not)\s+mind\s+(?:\S+\s+){0,3}$/.test(before)) return 1;
	if (
		NEG_BEFORE.test(before) ||
		NEG_VERB.test(before) ||
		// "dallas no, houston yes": a bare "no" closing the clause.
		/^\s*(?:no|nope|no thanks)\s*$/.test(after) ||
		NEG_AFTER.test(after) ||
		(negTag && negNear(before, a, start, clear))
	)
		return -1;
	if (PREFER_BEFORE.test(before) || PREFER_AFTER.test(after)) return 2;
	// "no hoa homes in austin" reads negative but the "no" is about a filter: fallback only without one.
	if (mood <= MOOD_NEG && clear(a, b)) return -1;
	if (mood >= MOOD_POS) return 2;
	return 1;
}

/**
 * Add nicknames (GEO_ALIASES) and Saint / Fort / Mount short forms ("st louis") to an index's
 * name map, once per index. The alias target goes first, so it wins over a same-named town.
 */
const ALIASED = new WeakSet<GeoIndex>();
const SHORT: Record<string, string> = NAME_SHORT_FORMS;
function withAliases(index: GeoIndex) {
	if (ALIASED.has(index)) return index;
	ALIASED.add(index);
	const byPath = new Map(index.items.map((g) => [g.path, g]));
	for (const [name, list] of [...index.byName]) {
		const [first, ...rest] = name.split(' ');
		if (SHORT[first] && rest.length) {
			const key = [SHORT[first], ...rest].join(' ');
			if (!index.byName.has(key)) index.byName.set(key, list);
		}
	}
	for (const [alias, path] of Object.entries(GEO_ALIASES)) {
		const item = byPath.get(path);
		if (!item) continue;
		const list = index.byName.get(alias) || [];
		index.byName.set(alias, [item, ...list.filter((g) => g !== item)]);
		// Alias words are place words: never spell-corrected ("cincy", "sactown").
		for (const w of alias.split(' ')) if (!index.vocab.has(w)) index.vocab.set(w, item.population);
	}
	return index;
}

export const geoLabel = (geo: Pick<GeoItem, 'name' | 'state' | 'type'>) =>
	geo.type === 'state' ? geo.name : `${geo.name}, ${geo.state}`;

/**
 * Interpret a raw query. `tags` from the NLP worker (or null); `geo` is the offline geo index:
 * with it, places are the geo names the sentence really means (weak side mentions dropped);
 * without it, any run of leftover content words is a place.
 */
export function extractQuery(
	raw: string,
	tags: Tag[] | null = null,
	geo?: GeoIndex,
	prior?: (item: GeoItem) => number,
	context?: GeoContext,
): Parsed {
	if (geo) withAliases(geo);
	const geoWords = geo?.vocab;
	const words = joinNumbers(raw, splitWords(raw, tags));
	// Lowercase, apostrophes as spaces' stand-ins removed in place (same length: indexes match raw).
	const lower = raw
		.toLowerCase()
		.replace(/['’]/g, ' ')
		.replace(/\bdon t\b/g, 'dont ')
		.replace(/\b(\w+)n t\b/g, '$1nt ');
	// "…no, I changed my mind…": a preference said before the change no longer counts.
	let changeAt = -1;
	// Start of the first place named after the last change of mind (set when places resolve).
	let changeTo = -1;
	// the end of the cue: its own words ("no wait") do not negate the place after it
	for (const m of lower.matchAll(CHANGE_MIND)) changeAt = m.index! + m[0].length;
	// After a contrast word ("i love austin, that said dallas is cheaper") an earlier liking no
	// longer wins: it drops to neutral, so a later place takes over. Dislikes stay.
	let contrastAt = -1;
	for (const m of lower.matchAll(CONTRAST)) contrastAt = m.index!;
	// `mood`: false skips the sentiment guess (a "near X" phrase is a request by itself).
	const wantAt = (start: number, end: number, mood = true) =>
		Math.min(
			start < changeAt || start < contrastAt ? 1 : 2,
			wantOf(
				lower,
				start,
				end,
				words.some((w) => w.neg && w.start >= start && w.end <= end),
				(a, b) => !chips.some((c) => c.kind !== 'place' && c.start >= a && c.end <= b),
				mood ? words.find((w) => w.start >= start)?.mood : 0,
			),
		);
	const corrected = new Set<number>();
	const corrections: Correction[] = [];
	// 1. Spelling: unknown content words take the closest vocabulary or geo word.
	for (const w of words) {
		if (/\d/.test(w.norm) || STOP.has(w.norm) || KNOWN.has(w.norm) || KNOWN.has(w.lemma)) continue;
		if (SKIP_POS.has(w.pos) || geoWords?.has(w.norm) || PLEX_NAME.test(w.norm)) continue;
		const fixed = unitWord(w.norm) || correctWord(w.norm, geoWords);
		if (fixed && fixed !== w.norm) {
			// An inflection ("closer" → "close") matches the word without counting as a typo.
			if (w.norm.startsWith(fixed) || fixed.startsWith(w.norm)) {
				w.norm = fixed;
				continue;
			}
			corrections.push({ original: w.text, corrected: fixed, start: w.start, end: w.end });
			corrected.add(words.indexOf(w));
			w.norm = fixed;
			w.lemma = '';
		}
	}
	// 1b. Two-word names with a short typo ("sna francisco", "new yrok", "las vegs"): fix one side
	// by one edit when the pair then names a place.
	if (geo) {
		for (let i = 0; i + 1 < words.length; i++) {
			const pair = [words[i], words[i + 1]];
			if (pair.some((w) => !/^[a-z]{3,}$/.test(w.norm) || STOP.has(w.norm))) continue;
			if (geo.byName.has(`${pair[0].norm} ${pair[1].norm}`)) continue;
			// Part of a longer name ("texas hill country") is not a typo of a two-word one.
			const before = words[i - 1]?.norm;
			const after = words[i + 2]?.norm;
			if (
				(before && geo.byName.has(`${before} ${pair[0].norm} ${pair[1].norm}`)) ||
				(after && geo.byName.has(`${pair[0].norm} ${pair[1].norm} ${after}`))
			)
				continue;
			for (const [side, w] of pair.entries()) {
				const other = pair[1 - side].norm;
				const fixed = [...geoWords!.keys()].find(
					(g) =>
						g[0] === w.norm[0] &&
						editDistance(w.norm, g, 1) === 1 &&
						geo.byName.has(side ? `${other} ${g}` : `${g} ${other}`),
				);
				if (!fixed) continue;
				corrections.push({ original: w.text, corrected: fixed, start: w.start, end: w.end });
				corrected.add(i + side);
				w.norm = fixed;
				break;
			}
		}
	}
	const chips: Draft[] = [];
	const used = new Array(words.length).fill(false);
	const span = (from: number, to: number) => ({
		start: words[from].start,
		end: words[to].end,
		original: raw.slice(words[from].start, words[to].end),
		level: (corrections.some((c) => c.start >= words[from].start && c.end <= words[to].end)
			? 'fuzzy'
			: 'exact') as ChipLevel,
	});
	const add = (
		kind: ChipKind,
		label: string,
		from: number,
		to: number,
		extra: Partial<Chip> = {},
	) => {
		for (let k = from; k <= to; k++) used[k] = true;
		chips.push({ id: `${kind}:${words[from].start}`, kind, label, ...span(from, to), ...extra });
	};
	// 2. Filters from the whitelist (helpers/filter.ts ranges): "under 500k", "300k-500k",
	// "3 beds", "3br", "3bd2ba", "2b 2b" (bed, then bath), "3x2".
	type Unit = keyof typeof RANGE_UNITS;
	const unitOf = (u = '') =>
		(Object.keys(RANGE_UNITS) as Unit[]).find((k) => (RANGE_UNITS[k] as string[]).includes(u));
	// A bare "b" is a bath only right after a bed ("2b 2b", "3 b 2 b"); later it is a bed again.
	let bedEnd = -2;
	let rentAt = -1;
	const replaces = new Set<string>();
	const rooms = (pairs: [number, Unit][], from: number, to: number) => {
		const filter: { bed?: { min: number }; bath?: { min: number } } = {};
		for (const [n, unit] of pairs) {
			const bed = unit === 'bed' || (unit === 'either' && !filter.bed && bedEnd !== from - 1);
			filter[bed ? 'bed' : 'bath'] = { min: n };
		}
		bedEnd = filter.bed && !filter.bath ? to : -2;
		const label = [
			filter.bed && `${filter.bed.min}+ beds`,
			filter.bath && `${filter.bath.min}+ baths`,
		]
			.filter(Boolean)
			.join(' · ');
		return { label, filter };
	};
	const addFilter = (label: string, from: number, to: number, filter: Record<string, unknown>) =>
		add('dimension', label, from, to, { dimension: { type: 'range', label, value: '', filter } });
	// "10% down", "10 percent down": the share of the price paid down.
	const downPct = words
		.map((x, k) => {
			const rest = raw.slice(x.end).trimStart().toLowerCase();
			const n = parseAmount(x.norm);
			return n && n <= 100 && PRICE_CUES.pct.some((p) => rest.startsWith(p)) ? n : 0;
		})
		.find(Boolean);
	// A rent word lets a small amount be a price ("room for rent under 900").
	const rentQuery = words.some((x) => x.norm.startsWith('rent'));
	// A payment word makes a monthly amount a mortgage payment, not a rent.
	const buyMonthly = words.some((x) => BUY_MONTHLY.has(x.norm));
	for (let i = 0; i < words.length; i++) {
		if (used[i]) continue;
		const w = words[i].norm;
		const glued = /^(\d{1,2})([a-z]+)(?:(\d{1,2})([a-z]+))?$/.exec(w);
		const u1 = glued && unitOf(glued[2]);
		const u2 = glued?.[3] ? unitOf(glued[4]) : undefined;
		if (glued && u1 && (!glued[3] || u2)) {
			const r = rooms([[+glued[1], u1], ...(u2 ? [[+glued[3], u2] as [number, Unit]] : [])], i, i);
			addFilter(r.label, i, i, r.filter);
			continue;
		}
		const cross = /^(\d)x(\d)$/.exec(w);
		if (cross) {
			const r = rooms(
				[
					[+cross[1], 'bed'],
					[+cross[2], 'bath'],
				],
				i,
				i,
			);
			addFilter(r.label, i, i, r.filter);
			continue;
		}
		const between = /^(\$?[\d.,]+[km]?)-(\$?[\d.,]+[km]?)$/.exec(w);
		if (between) {
			// "300-400k": the low side shares the high side's suffix.
			const tail = /[km]$/i.exec(between[2])?.[0] || '';
			const loText = /[km]$/i.test(between[1]) ? between[1] : between[1] + tail;
			const [lo, hi] = [parseAmount(loText), parseAmount(between[2])];
			if (lo && hi && lo >= 1000 && hi > lo) {
				addFilter(`Price ${money(lo)}–${money(hi)}`, i, i, { price: { min: lo, max: hi } });
				continue;
			}
		}
		// "4-plex", "6 unit", "8unit", "12 units": a unit count makes a multi-family building.
		if (PLEX_NAME.test(w)) {
			add('dimension', MULTI_FAMILY.label, i, i, { dimension: MULTI_FAMILY });
			continue;
		}
		const unitCount = /^(\d{1,3})(?:-?(?:plex|unit|units))?$/.exec(w);
		const unitWord = PLEX_WORDS.has(words[i + 1]?.norm || '');
		if (unitCount && +unitCount[1] >= 2 && (w !== unitCount[1] || unitWord)) {
			const to = w !== unitCount[1] ? i : i + 1;
			add('dimension', MULTI_FAMILY.label, i, to, { dimension: MULTI_FAMILY });
			i = to;
			continue;
		}
		const roomSpan = /^(\d)-(\d)$/.exec(w);
		const spanUnit = roomSpan && unitOf(words[i + 1]?.norm);
		if (roomSpan && spanUnit && spanUnit !== 'either') {
			const [lo, hi] = [+roomSpan[1], +roomSpan[2]];
			const key = spanUnit === 'bed' ? 'bed' : 'bath';
			addFilter(`${lo}–${hi} ${spanUnit}s`, i, i + 1, { [key]: { min: lo, max: hi } });
			i++;
			continue;
		}
		let amount = parseAmount(w);
		if (amount === null) {
			// "half acre lot", "under quarter acre": a fraction word before "acre".
			const fraction = (ACRE_FRACTIONS as Record<string, number>)[w];
			// "half an acre": skip the article.
			const gap = words[i + 1]?.norm === 'an' || words[i + 1]?.norm === 'a' ? 1 : 0;
			if (fraction && CUE.acre.has(words[i + 1 + gap]?.norm || '')) {
				const rangeBefore = RANGE_PHRASES.find(
					(p) => i - p.words.length >= 0 && matchAt(words, i - p.words.length, p.words),
				);
				const side = rangeBefore?.side === 'max' ? 'max' : 'min';
				const start = rangeBefore ? i - rangeBefore.words.length : i;
				addFilter(`Lot ${bound(side)} ${w} acre`, start, i + 1 + gap, {
					lot: { [side]: Math.round(fraction * ACRE_SQFT) },
				});
				i += 1 + gap;
			}
			continue;
		}
		// "1.5 million", "500 thousand", "400 grand".
		const scale = SCALE[words[i + 1]?.norm || ''];
		let last = i;
		if (scale) {
			amount *= scale;
			last = i + 1;
		}
		const unit = scale ? undefined : unitOf(words[i + 1]?.norm);
		const before = RANGE_PHRASES.find(
			(p) => i - p.words.length >= 0 && matchAt(words, i - p.words.length, p.words),
		);
		// "3 or 4 bedrooms": a room range.
		const orHi = /^(or|to)$/.test(words[i + 1]?.norm || '')
			? parseAmount(words[i + 2]?.norm || '')
			: null;
		const orUnit = orHi !== null ? unitOf(words[i + 3]?.norm) : undefined;
		if (!scale && orUnit && orUnit !== 'either' && orHi! > amount && orHi! < 20) {
			const key = orUnit === 'bed' ? 'bed' : 'bath';
			addFilter(`${amount}–${orHi} ${orUnit}s`, i, i + 3, {
				[key]: { min: amount, max: orHi },
			});
			i += 3;
			continue;
		}
		const from = before ? i - before.words.length : i;
		// Monthly payment ("2500 a month", "under 2k/mo") → max price.
		let m = last + 1;
		if (PRICE_CUES.monthlyLead.includes(words[m]?.norm)) m++;
		// The month word may lead too: "monthly payment stays under 3500".
		const monthBefore = () => words.slice(Math.max(0, i - 5), i).some((x) => MONTH.has(x.norm));
		if (
			amount >= 500 &&
			buyMonthly &&
			(PRICE_CUES.monthly.includes(words[m]?.norm) || monthBefore())
		) {
			const price = amount * PRICE_CUES.monthlyToPrice;
			const end = PRICE_CUES.monthly.includes(words[m]?.norm) ? m : last;
			addFilter(`Price ≤ ${money(price)}`, before ? from : i, end, { price: { max: price } });
			i = end;
			continue;
		}
		// Words of a cue phrase before the amount (past a link word) or right after it.
		const cueAround = (phrases: string[][]) => {
			const linked = PRICE_CUES.link.includes(words[i - 1]?.norm) ? 1 : 0;
			for (const p of phrases) {
				const back = i - linked - p.length;
				if (back >= 0 && matchAt(words, back, p)) return [back, last];
				if (matchAt(words, last + 1, p)) return [i, last + p.length];
			}
			return null;
		};
		const queryWords = lower.split(/\W+/);
		// Income ("i make 120k a year", "salary 90k") with an afford word → max price = income x 4.
		const incomeCue =
			!before && amount >= 1000 && queryWords.some((x) => PRICE_CUES.afford.includes(x))
				? cueAround(INCOME_PHRASES)
				: null;
		if (incomeCue) {
			let end = incomeCue[1];
			while (PRICE_CUES.incomeTail.includes(words[end + 1]?.norm)) end++;
			const price = amount * PRICE_CUES.incomeToPrice;
			addFilter(`Price ≤ ${money(price)}`, incomeCue[0], end, { price: { max: price } });
			i = end;
			continue;
		}
		// Loan amount ("$400k mortgage", "loan amount 320k") → price = loan / (1 - down share).
		const loanCue =
			!before && amount >= 1000 && !queryWords.some((x) => PRICE_CUES.monthly.includes(x))
				? cueAround(LOAN_PHRASES)
				: null;
		if (loanCue) {
			const price = Math.round(amount / (1 - PRICE_CUES.defaultDownPct / 100));
			addFilter(`Price ≤ ${money(price)}`, loanCue[0], loanCue[1], { price: { max: price } });
			i = loanCue[1];
			continue;
		}
		// Pre-approval ("pre-approved for 450k") → max price = amount.
		const linkedAt = PRICE_CUES.link.includes(words[i - 1]?.norm) ? 1 : 0;
		const approved = APPROVED_PHRASES.find(
			(p) => i - linkedAt - p.length >= 0 && matchAt(words, i - linkedAt - p.length, p),
		);
		if (approved && amount >= 1000) {
			addFilter(`Price ≤ ${money(amount)}`, i - linkedAt - approved.length, last, {
				price: { max: amount },
			});
			i = last;
			continue;
		}
		// Down payment or equity ("80k down", "put down 40k", "200k equity") → max price.
		if (amount >= 1000 && !before) {
			let cueFrom = -1;
			let cueTo = -1;
			for (const p of DOWN_PHRASES) {
				const linked = PRICE_CUES.link.includes(words[i - 1]?.norm) ? 1 : 0;
				const back = i - linked - p.length;
				if (back >= 0 && matchAt(words, back, p)) [cueFrom, cueTo] = [back, last];
				for (let k = last + 1; cueFrom < 0 && k <= last + PRICE_CUES.window; k++) {
					if (!words[k] || /\d/.test(words[k].norm)) break;
					if (matchAt(words, k, p)) [cueFrom, cueTo] = [i, k + p.length - 1];
				}
				if (cueFrom >= 0) break;
			}
			if (cueFrom >= 0) {
				const price = Math.round(amount / ((downPct || PRICE_CUES.defaultDownPct) / 100));
				addFilter(`Price ≤ ${money(price)}`, cueFrom, cueTo, { price: { max: price } });
				i = cueTo;
				continue;
			}
			// "20% down on a 500k home": the price is explicit, the percent is context.
			if (downPct && !/^\d{5}$/.test(w)) {
				addFilter(`Price ≤ ${money(amount)}`, i, last, { price: { max: amount } });
				i = last;
				continue;
			}
		}
		if (unit && amount < 20) {
			// "at most 2 beds" / "under 3 baths" → max; otherwise a minimum ("3 beds" = 3+,
			// "more than 2 baths" = 3+). The range words join the chip.
			if (before?.side === 'max' && unit !== 'either') {
				const key = unit === 'bed' ? 'bed' : 'bath';
				addFilter(`≤ ${amount} ${unit}s`, from, i + 1, { [key]: { max: amount } });
			} else {
				const n = before && CUE.strictMin.has(before.words.join(' ')) ? amount + 1 : amount;
				const r = rooms([[n, unit]], i, i + 1);
				addFilter(r.label, from, i + 1, r.filter);
			}
			i++;
			continue;
		}
		// House or lot size: "at least 2000 sqft", "under 1500 square feet", "lot over 1 acre".
		// "1500 to 2000 sq ft": the unit after the second number covers both.
		const sizeUnitAt = (k: number) =>
			CUE.sqft.has(words[k]?.norm || '')
				? 1
				: CUE.sqftPair.has(words[k]?.norm || '') && CUE.sqftTail.has(words[k + 1]?.norm || '')
					? 2
					: 0;
		const sizeHi = /^(to|and|or)$/.test(words[i + 1]?.norm || '')
			? parseAmount(words[i + 2]?.norm || '')
			: null;
		if (!scale && sizeHi && sizeHi > amount && sizeUnitAt(i + 3)) {
			const end = i + 2 + sizeUnitAt(i + 3);
			addFilter(`Size ${amount}–${sizeHi} sqft`, from, end, { sqft: { min: amount, max: sizeHi } });
			i = end;
			continue;
		}
		const sizeWord = scale ? '' : words[i + 1]?.norm || '';
		const sqftLen = CUE.sqft.has(sizeWord)
			? 1
			: CUE.sqftPair.has(sizeWord) && CUE.sqftTail.has(words[i + 2]?.norm || '')
				? 2
				: 0;
		const acre = CUE.acre.has(sizeWord);
		if (sqftLen || acre) {
			const lotWord = CUE.lot.has(words[from - 1]?.norm || '');
			const lot = acre || lotWord;
			const side = before?.side === 'max' ? 'max' : 'min';
			const strict =
				!lot && side === 'min' && !!before && CUE.strictMin.has(before.words.join(' '));
			const n = (acre ? Math.round(amount * ACRE_SQFT) : amount) + (strict ? 1 : 0);
			const end = i + (acre ? 1 : sqftLen);
			const shown = acre ? `${amount} acre${amount === 1 ? '' : 's'}` : `${amount} sqft`;
			addFilter(`${lot ? 'Lot' : 'Size'} ${bound(side)} ${shown}`, lotWord ? from - 1 : from, end, {
				[lot ? 'lot' : 'sqft']: { [side]: n },
			});
			i = end;
			continue;
		}
		// Year built: "built after 2010", "newer than 2015", "built before 1990".
		const unitNext = CUE.yearNot.has(words[i + 1]?.norm || '');
		if (!scale && !unitNext && /^\d{4}$/.test(w) && amount >= 1900 && amount <= 2100) {
			let k = i;
			while (k > i - 3 && CUE.year.has(words[k - 1]?.norm || '')) k--;
			const cue = words.slice(k, i).map((x) => x.norm);
			if (cue.some((x) => CUE.yearAnchor.has(x))) {
				const side = cue.some((x) => CUE.yearMax.has(x)) ? 'max' : 'min';
				addFilter(`Built ${bound(side)} ${amount}`, k, i, {
					year: { [side]: amount },
				});
				continue;
			}
		}
		// HOA fee: "hoa under 200", "hoa fees below $300".
		const hoaAt = [from - 1, from - 2].find(
			(k) =>
				CUE.hoa.has(words[k]?.norm || '') && (k === from - 1 || CUE.fee.has(words[k + 1].norm)),
		);
		if (hoaAt !== undefined && amount < 5000) {
			const side = before?.side === 'min' ? 'min' : 'max';
			// "monthly dues": the month word is part of the cue, not a rent.
			const hoaFrom = PRICE_CUES.monthly.includes(words[hoaAt - 1]?.norm) ? hoaAt - 1 : hoaAt;
			addFilter(`HOA ${bound(side)} ${money(amount)}`, hoaFrom, last, {
				hoa: { [side]: amount },
			});
			i = last;
			continue;
		}
		// Postfix: "300k budget", "500k max", "400k tops", "500k or less", "$3000/month".
		const after = words[last + 1]?.norm || '';
		const orLess = after === 'or' && OR_LESS.has(words[last + 2]?.norm || '');
		const monthAt = MONTH.has(after)
			? last + 1
			: /^(a|per)$/.test(after) && MONTH.has(words[last + 2]?.norm || '')
				? last + 2
				: -1;
		if (!before && amount >= 1000 && (POSTFIX_MAX.has(after) || orLess || monthAt > 0)) {
			const end = orLess ? last + 2 : monthAt > 0 ? monthAt : last + 1;
			addFilter(`Price ≤ ${money(amount)}`, i, end, { price: { max: amount } });
			if (monthAt > 0) rentAt = monthAt;
			i = end;
			continue;
		}
		// "around 500k": about ±10%; the cue word before it ("budget around") goes with it.
		if (!before && amount >= 1000 && !/^\d{5}$/.test(w) && AROUND.has(words[i - 1]?.norm || '')) {
			const from = POSTFIX_MAX.has(words[i - 2]?.norm || '') ? i - 2 : i - 1;
			const [lo, hi] = [Math.round(amount * 0.9), Math.round(amount * 1.1)];
			addFilter(`Price ${money(lo)}–${money(hi)}`, from, last, { price: { min: lo, max: hi } });
			i = last;
			continue;
		}
		// A bare amount after a price ("under 500k, ok make it 600k") replaces that price's side.
		const lastPrice =
			!/^\d{5}$/.test(w) &&
			[...chips].reverse().find((c) => c.dimension?.filter && 'price' in c.dimension.filter);
		if (!before && amount >= 1000 && lastPrice) {
			const bounds = lastPrice.dimension!.filter!.price as Range;
			const min = bounds.min !== undefined && bounds.max === undefined;
			addFilter(`Price ${min ? '≥' : '≤'} ${money(amount)}`, i, last, {
				price: { [min ? 'min' : 'max']: amount },
			});
			// "no 400k" is a correction, not a refusal.
			replaces.add(chips.at(-1)!.id);
			i = last;
			continue;
		}
		// A bare decimal after a range cue is a price in millions ("go over like 1.6", "under 1.2").
		// Filler words may sit between ("like", "about").
		const bare =
			/^\d{1,2}\.\d+$/.test(w) &&
			amount < 20 &&
			!scale &&
			!unit &&
			!rentQuery &&
			!BARE_NOT_PRICE.has(words[last + 1]?.norm || '');
		let cueAt = i;
		while (bare && cueAt > 0 && BARE_FILLER.has(words[cueAt - 1].norm)) cueAt--;
		const bareCue =
			bare &&
			RANGE_PHRASES.find(
				(p) => cueAt - p.words.length >= 0 && matchAt(words, cueAt - p.words.length, p.words),
			);
		if (bareCue) {
			const price = Math.round(amount * 1e6);
			const side = bareCue.side;
			addFilter(`Price ${bound(side)} ${money(price)}`, cueAt - bareCue.words.length, last, {
				price: { [side]: price },
			});
			if (CEILING.has(bareCue.words.join(' '))) replaces.add(chips.at(-1)!.id);
			i = last;
			continue;
		}
		if (before && amount >= (rentQuery ? PRICE_CUES.rentMin : 1000)) {
			// "between 300k and 500k", "from 300k to 500k": one span filter.
			const link = words[last + 1]?.norm;
			const hiAt = link === 'and' || link === 'to' ? last + 2 : -1;
			let hi = hiAt > 0 ? parseAmount(words[hiAt]?.norm || '') : null;
			if (hi !== null && SCALE[words[hiAt + 1]?.norm || '']) hi *= SCALE[words[hiAt + 1].norm];
			const span = before.words[0] === 'between' || (before.words[0] === 'from' && link === 'to');
			if (span && hi && hi > amount) {
				const end = SCALE[words[hiAt + 1]?.norm || ''] ? hiAt + 1 : hiAt;
				addFilter(`Price ${money(amount)}–${money(hi)}`, i - before.words.length, end, {
					price: { min: amount, max: hi },
				});
				i = end;
				continue;
			}
			const label = `Price ${bound(before.side)} ${money(amount)}`;
			addFilter(label, i - before.words.length, last, {
				price: { [before.side === 'max' ? 'max' : 'min']: amount },
			});
			i = last;
		}
	}
	// A price with "rent" or "a month" nearby is a rental search ("rent under 2000").
	const rentWord = words.findIndex((w, k) => !used[k] && (w.norm === 'rent' || MONTH.has(w.norm)));
	if (
		rentAt < 0 &&
		rentWord >= 0 &&
		!buyMonthly &&
		chips.some((c) => c.dimension?.filter && 'price' in c.dimension.filter)
	)
		rentAt = rentWord;
	if (rentAt >= 0) addFilter('Rental', rentAt, rentAt, { propertyStatus: 'rental' });
	// 2b. "Near" phrases: a school claims its words, so no place chip comes from them ("Austin"
	// in "near austin high school"). Near Me stays with the vocabulary (§4); an employer's
	// place words stay (§5c drops them only when they are the anchor's name).
	const hits = proximityHits(raw, lower, wantAt);
	for (const h of hits.filter((n) => n.kind === 'school'))
		words.forEach((w, k) => {
			if (w.start >= h.target[0] && w.end <= h.target[1]) used[k] = true;
		});
	// 3. Multi-word geo names claim their words before the vocabulary ("salt lake city").
	const isContent = (w: Word, i: number) =>
		!used[i] &&
		!STOP.has(w.norm) &&
		// A word of a place name counts whatever its tag ("springs" is tagged a verb).
		(!SKIP_POS.has(w.pos) || !!geoWords?.has(w.norm)) &&
		(!/\d/.test(w.norm) || /^\d{5}$/.test(w.norm));
	// Stop words stay, marked, so a name with one inside matches ("valley of the sun",
	// "the woodlands"); searchGeoCandidatesByWords never takes one on its own.
	const mentionWords = (): MentionWord[] =>
		words.map((w, i) =>
			isContent(w, i)
				? { norm: w.norm, upper: /^[A-Z]/.test(w.text), corrected: corrected.has(i) }
				: !used[i] && STOP.has(w.norm)
					? { norm: w.norm, upper: false, corrected: false, stop: true }
					: null,
		);
	// A town named like a vocabulary phrase ("log cabin") is the property type, not the town.
	const cands: GeoCandidate[] = (
		geo ? searchGeoCandidatesByWords(geo, mentionWords(), 2) : []
	).filter(
		(c) =>
			c.from === c.to ||
			!ENTRIES.some(
				(e) =>
					e.dimension?.type === 'propertyType' &&
					e.words.length === c.to - c.from + 1 &&
					matchAt(words, c.from, e.words),
			),
	);
	const claim = (c: GeoCandidate, on: boolean) => {
		for (let k = c.from; k <= c.to; k++) used[k] = on;
	};
	cands.forEach((c) => claim(c, true));
	// 4. Vocabulary phrases, longest first. Plain-noun phrases ("my house") carry no filter.
	for (const p of PLAIN_PHRASES) {
		const pw = p.split(' ');
		for (let i = 0; i + pw.length <= words.length; i++) {
			if (matchAt(words, i, pw)) for (let k = 0; k < pw.length; k++) used[i + k] = true;
		}
	}
	for (let i = 0; i < words.length; i++) {
		if (used[i]) continue;
		const entry = [
			...(ENTRY_BY_FIRST.get(words[i].norm) || []),
			...(words[i].lemma !== words[i].norm ? ENTRY_BY_FIRST.get(words[i].lemma) || [] : []),
		]
			.sort((a, b) => b.words.length - a.words.length)
			.find((e) => matchAt(words, i, e.words) && e.words.every((_, k) => !used[i + k]));
		if (!entry) continue;
		const to = i + entry.words.length - 1;
		// "rent house", "rent condo": rent before a home type is the Rental wish, not the metric.
		// "rent room house": a bare "room" has no filter, so it is skipped.
		const roomSkip = /^rooms?$/.test(words[to + 1]?.norm || '') ? 1 : 0;
		const next = words[to + 1 + roomSkip];
		const rentHome =
			entry.metric?.key === 'rent' &&
			next &&
			[...(ENTRY_BY_FIRST.get(next.norm) || []), ...(ENTRY_BY_FIRST.get(next.lemma) || [])].some(
				(e) => e.dimension?.type === 'propertyType',
			);
		if (rentHome) add('dimension', STATUS_RENTAL.label, i, to, { dimension: STATUS_RENTAL });
		else if (entry.metric) add('metric', entry.metric.label, i, to, { metric: entry.metric });
		else {
			const d = entry.dimension!;
			// One chip per wish ("quiet suburb", "home for sale"); the extra words just join it.
			const twin = chips.find((c) => c.dimension?.type === d.type && c.dimension.value === d.value);
			if (twin) {
				for (let k = i; k <= to; k++) used[k] = true;
				twin.spans = [...(twin.spans || [[twin.start, twin.end]]), [words[i].start, words[to].end]];
			} else add('dimension', d.label, i, to, { dimension: d });
		}
		i = to;
	}
	// 4b. Household: counted people size the bedrooms ("3 boys 1 girl, my wife and her parents").
	// One room for the couple, one for live-in parents, kids two to a room by gender.
	const NUM_WORD: Record<string, number> = {
		one: 1,
		a: 1,
		an: 1,
		two: 2,
		three: 3,
		four: 4,
		five: 5,
		six: 6,
	};
	const kidRooms = { boys: 0, girls: 0, kids: 0 };
	let adults = 1;
	let elders = 0;
	let first = -1;
	let last = -1;
	for (let i = 0; i < words.length; i++) {
		const w = words[i];
		const group = (['boys', 'girls', 'kids', 'spouse', 'elders', 'elder'] as const).find(
			(k) => CUE[k].has(w.norm) || CUE[k].has(w.lemma),
		);
		if (!group) continue;
		const prev = words[i - 1]?.norm || '';
		const n = /^\d{1,2}$/.test(prev) ? +prev : NUM_WORD[prev];
		if (group === 'spouse') adults = 2;
		else if (group === 'elders') elders = 2;
		else if (group === 'elder') elders = Math.max(elders, 1);
		else if (n) kidRooms[group] += n;
		else continue;
		if (first < 0) first = n ? i - 1 : i;
		last = i;
	}
	const kidCount = kidRooms.boys + kidRooms.girls + kidRooms.kids;
	// Parents count only when they live with a household ("condo for my mom" is not one).
	if (elders && adults < 2 && !kidCount) elders = 0;
	else if (elders && !chips.some((c) => c.dimension?.value === 'multiGen'))
		chips.push({
			id: `dimension:multiGen:${words[last].start}`,
			kind: 'dimension',
			label: 'Multigenerational',
			...span(last, last),
			dimension: INTENT_MULTIGEN,
		});
	const hasRooms = chips.some(
		(c) => c.dimension?.type === 'range' && (c.dimension.filter?.bed as Range)?.min !== undefined,
	);
	if ((kidCount || elders) && !hasRooms) {
		const beds =
			1 +
			(elders ? 1 : 0) +
			Math.ceil(kidRooms.boys / 2) +
			Math.ceil(kidRooms.girls / 2) +
			Math.ceil(kidRooms.kids / 2);
		// The household count replaces the family default ("kids" → 3+ beds).
		for (const c of chips)
			if ((c.dimension?.filter?.bed as Range)?.min !== undefined && c.dimension!.type !== 'range') {
				const { bed, ...rest }: Record<string, any> = c.dimension!.filter!;
				if (bed.max !== undefined) rest.bed = { max: bed.max };
				c.dimension = { ...c.dimension!, filter: Object.keys(rest).length ? rest : undefined };
			}
		const label = `Household of ${adults + elders + kidCount} · ${beds}+ beds`;
		chips.push({
			id: `dimension:${words[first].start}`,
			kind: 'dimension',
			label,
			...span(first, last),
			dimension: { type: 'range', label, value: 'household', filter: { bed: { min: beds } } },
		});
	}
	// 5. Places.
	if (geo) {
		cands.forEach((c) => claim(c, false));
		const single = searchGeoCandidatesByWords(
			geo,
			mentionWords().map((w, i) => (cands.some((c) => i >= c.from && i <= c.to) ? null : w)),
		);
		const dropped: GeoMention[] = [];
		// "prefer X" helps X survive a bigger place; "not X" sinks it (it may still show, struck).
		const all = [...cands, ...single];
		const named = new Set(
			all.flatMap((c) => c.items.filter((g) => g.type === 'state').map((g) => g.state)),
		);
		// After a change of mind the next place named is the new pick.
		changeTo =
			changeAt < 0
				? -1
				: Math.min(
						...all
							.map((c) => words[c.from].start)
							// "decided not to buy in dallas, austin instead": a negated place is not the pick.
							.filter(
								(s) => s > changeAt && !/\b(?:not|no|never)\b/.test(lower.slice(changeAt, s)),
							),
					);
		const wantOfCand = new Map<GeoCandidate, number>();
		const boost = (c: GeoCandidate, item: GeoItem) => {
			if (item.type !== 'state' && item.type !== 'zipcode' && !named.has(item.state)) {
				// Guards: a person ("my friend Jackson") or a weak one-word name needs a cue.
				const typed = (k: number) => words[k]?.text.toLowerCase() || '';
				const prev = typed(c.from - 1);
				const next = typed(c.to + 1);
				if (PERSON_BEFORE.has(prev) || PERSON_AFTER.has(next)) return NOISE;
				const oneWord = c.from === c.to;
				const weak =
					COMMON_WORD_PLACES.has(words[c.from].norm) ||
					RANGE_WORD_SET.has(words[c.from].norm) ||
					(!c.upper && item.population < SMALL_TOWN);
				if (oneWord && weak && !PLACE_PREPS.has(prev)) return NOISE;
			}
			let w = wantOfCand.get(c);
			if (w === undefined) wantOfCand.set(c, (w = wantAt(words[c.from].start, words[c.to].end)));
			return w === 2 || (w >= 0 && words[c.from].start === changeTo) ? 3 : w < 0 ? -3 : 0;
		};
		// Signals that split close same-name places, in order: user location, previous search, geo alias.
		// Population (the score) decides only when the gap is wide; a close pair goes back as a choice.
		const only = (list: GeoItem[]) => (list.length === 1 ? list[0] : undefined);
		const resolve = (c: GeoCandidate, items: GeoItem[]) => {
			const user = context?.user;
			const before = context?.previous || [];
			const alias = (GEO_ALIASES as Record<string, string>)[
				words
					.slice(c.from, c.to + 1)
					.map((w) => w.norm)
					.join(' ')
			];
			return (
				(user && only(items.filter((g) => g.state === user.state))) ||
				(before.length && only(items.filter((g) => before.some((p) => p.state === g.state)))) ||
				items.find((g) => g.path === alias)
			);
		};
		const kept = pickGeoMentions(all, prior, dropped, boost, resolve);
		// A place named twice sits at its latest mention: the query streams, the last word wins
		// ("denver, go to boulder, back to denver" → Denver).
		const lastOwn = (m: GeoMention) =>
			m.parts.filter((c) => c.items.some((g) => g.path === m.item.path)).at(-1) || m.parts[0];
		const lastKept = Math.max(...kept.map((m) => lastOwn(m).from));
		// A real place that lost is shown too, struck: said before the final pick, or excluded.
		const earlier = dropped
			.filter(
				(m) =>
					m.parts[0].to < lastKept ||
					wantAt(words[lastOwn(m).from].start, words[lastOwn(m).to].end) < 0,
			)
			.map((m) => ({ ...m, early: true }));
		for (const m of [...kept, ...earlier] as (GeoMention & { early?: boolean })[]) {
			const main = lastOwn(m);
			const parts = [...m.parts].sort((a, b) => (a === main ? -1 : b === main ? 1 : 0));
			const [first] = parts;
			for (const c of parts) claim(c, true);
			// "city san mateo" / "san mateo county": a type word next to the name picks that type.
			const hint = chips.find(
				(c) =>
					c.dimension?.type === 'geoType' &&
					(raw.slice(c.end, words[first.from].start).trim() === '' ||
						raw.slice(words[first.to].end, c.start).trim() === ''),
			)?.dimension!.value;
			const typed =
				hint &&
				hint !== m.item.type &&
				first.items.find((g) => g.type === hint && g.state === m.item.state);
			if (typed) [m.item, m.choices] = [typed, undefined];
			chips.push({
				id: `place:${words[first.from].start}`,
				kind: 'place',
				label: geoLabel(m.item),
				start: words[first.from].start,
				end: words[first.to].end,
				original: parts.map((c) => raw.slice(words[c.from].start, words[c.to].end)).join(' … '),
				level: m.choices ? 'guessed' : parts.some((c) => c.corrected) ? 'fuzzy' : 'exact',
				geo: m.item,
				spans: parts.map((c) => [words[c.from].start, words[c.to].end]),
				...(m.choices ? { choices: m.choices, why: WHY.ambiguous } : {}),
				...(m.early ? { supersededBy: 'later' } : {}),
			});
		}
	}
	// A bare "nearby" with nothing but a home type ("any houses nearby") means near me.
	const bareNear = chips.find(
		(c) =>
			c.dimension?.type === 'proximity' &&
			/^(?:nearby|near by|close by)$/i.test(raw.slice(c.start, c.end)),
	);
	if (
		bareNear &&
		!hits.length &&
		chips.every((c) => c === bareNear || c.dimension?.type === 'propertyType')
	) {
		chips.splice(chips.indexOf(bareNear), 1, {
			...bareNear,
			label: INTENT_NEAR_ME.label,
			dimension: INTENT_NEAR_ME,
		});
	}
	// 5b. School words ("Elsa England Elementary School", "rate > 8 middle school") are one keyword.
	// A capitalized school name is not a place: the places inside it are dropped.
	const schoolQuery = parseSchoolQuery(raw);
	const schoolHit = hits.find((h) => h.kind === 'school');
	if (schoolQuery || schoolHit) {
		// The cue's school; else a capitalized name ("Elsa England Elementary School").
		const span = (m: RegExpMatchArray | null) =>
			m && { start: m.index!, end: m.index! + m[0].length, text: m[0] };
		const named = schoolHit
			? {
					start: schoolHit.target[0],
					end: schoolHit.target[1],
					text: raw.slice(...schoolHit.target),
				}
			: span(
					raw.match(
						// "… School" / "… Academy", or a level word alone ("Elsa England Elementary", "Westlake High").
						/(?:[A-Z][\w'.-]*\s+){1,4}(?:(?:Elementary|Middle|High|Primary|Intermediate)(?:\s+(?:School|Academy))?|School|Academy)\b/,
					),
				);
		const hit =
			named ||
			(schoolQuery &&
				span(
					raw.match(
						/\b(?:(?:elementary|middle|high|primary|junior high|pre-?k|preschool)\s+)?schools?\b/i,
					),
				));
		if (hit) {
			const { start, end } = hit;
			const overlaps = (c: Draft) => c.start < end && c.end > start;
			// "school district" is already a metric chip; a bare "school" metric gives way to this one.
			const metrics = chips.filter((c) => c.kind === 'metric' && overlaps(c));
			if (named || metrics.every((c) => c.end - c.start <= end - start)) {
				const label = named
					? hit.text
					: [
							(schoolQuery?.level || []).map(titleCase).join(' / '),
							'School',
							schoolQuery?.minRating ? `· ${schoolQuery.minRating}+` : '',
						]
							.filter(Boolean)
							.join(' ');
				const before = chips.length;
				const kept = chips.filter(
					(c) => !(overlaps(c) && (c.kind === 'metric' || (named && c.kind === 'place'))),
				);
				chips.length = 0;
				chips.push(...kept, {
					...(kept.length < before ? { why: WHY.overlap } : {}),
					id: `dimension:school:${start}`,
					kind: 'dimension',
					label,
					start,
					end,
					original: hit.text,
					level: 'exact',
					dimension: { type: 'school', label, value: 'school' },
				});
			}
		}
	}
	// 5c. POI words ("near Google", "near a gym", "walk to Whole Foods") are one keyword.
	// Places inside the POI words ("Apple Park", "Stanford") are not places; the rest stay.
	const poiQuery = parsePoiQuery(
		raw,
		chips
			.filter((c) => c.kind === 'place' && c.geo)
			.flatMap((c) => c.spans!.map(([a, b]) => raw.slice(a, b))),
		hits,
	);
	if (poiQuery) {
		const { start } = poiQuery;
		const nameEnd = poiQuery.end;
		const label = poiLabel(poiQuery);
		const kept = chips.filter(
			(c) => !(c.start < nameEnd && c.end > start && !(c.kind === 'place' && c.geo)),
		);
		const absorbed = chips.length > kept.length;
		chips.length = 0;
		chips.push(...kept, {
			...(absorbed ? { why: WHY.overlap } : {}),
			id: `dimension:poi:${start}`,
			kind: 'dimension',
			label,
			start,
			end: nameEnd,
			original: raw.slice(start, nameEnd),
			level: 'exact',
			dimension: {
				type: 'poi',
				label,
				value: poiQuery.name || poiQuery.categoryIds.join(','),
				poi: poiQuery,
			},
		});
	}
	// 5d/5e. Search-area chips by character span: a travel time with no POI is a radius around
	// the place ("within an hour of Austin"); "halfway between A and B" is their midpoint.
	const areaChip = (type: string, label: string, start: number, end: number, miles?: number) =>
		chips.push({
			id: `dimension:${type}:${start}`,
			kind: 'dimension',
			label,
			start,
			end,
			original: raw.slice(start, end),
			level: 'exact',
			dimension: { type, label, value: type, miles },
		});
	const travel = poiQuery ? null : travelMatch(raw);
	if (travel)
		areaChip('radius', `Within ${travel.miles} mi`, travel.start, travel.end, travel.miles);
	const mid = MIDPOINT.exec(raw);
	if (mid) areaChip('midpoint', 'Midpoint', mid.index, mid.index + mid[0].length);
	// Without the index: runs of remaining content words ("san luis obispo", "austin tx", "78701").
	let run: number[] = [];
	const flush = () => {
		if (run.length) {
			const names = run.map((k) => words[k].norm);
			// A trailing two-letter word after a name is a state code ("austin tx" → "Austin TX").
			const code = names.length > 1 && names[names.length - 1].length === 2 ? names.pop()! : '';
			add(
				'place',
				[titleCase(names.join(' ')), code.toUpperCase()].filter(Boolean).join(' '),
				run[0],
				run[run.length - 1],
			);
		}
		run = [];
	};
	for (let i = 0; i < words.length && !geo; i++) {
		const w = words[i];
		const content = isContent(w, i);
		// A comma ends a place unless a state code follows ("austin, tx").
		const comma = run.length && raw.slice(words[run[run.length - 1]].end, w.start).includes(',');
		if (!content || (comma && !(w.norm.length === 2 && i === words.length - 1))) flush();
		if (content) run.push(i);
	}
	flush();
	// Source and level of every chip (one pass: the chip builders above set only `level`).
	for (const c of chips) {
		const d = c.dimension;
		c.source =
			c.level === 'fuzzy'
				? 'fuzzy'
				: d && ['range', 'school', 'poi', 'radius', 'midpoint'].includes(d.type)
					? 'regex'
					: c.kind === 'place' && !c.geo
						? 'pos'
						: 'alias';
		if (c.source === 'pos') c.level = 'guessed';
		if (c.level === 'fuzzy') c.why ??= WHY.typo;
	}
	chips.sort((a, b) => a.start - b.start);
	// 6. Final picks. Each chip gets a want score from its clause ("not dallas" −1, "rather pick
	// dallas" 2, else 1). Unwanted chips are struck. Among places, the most wanted win; between
	// equals the query streams: a later place replaces an earlier one unless a list joins them.
	// A later filter replaces an earlier one on the same fields; a list merges them.
	// The place right after the last change of mind / decision is the pick (unless struck by "not").
	const want = new Map(
		chips.map((c) => {
			const w = wantAt(c.start, c.end);
			return [c.id, c.kind === 'place' && c.start === changeTo && w >= 0 ? 2 : w];
		}),
	);
	const placeChips = chips.filter((c) => c.kind === 'place');
	const compared = new Set<string>();
	// The conflict a chip lost to, by priority (see WHY).
	const lostWhy = (c: Draft) =>
		compared.has(c.id)
			? WHY.compare
			: want.get(c.id)! < 0
				? WHY.negation
				: c.start < changeAt
					? WHY.changeOfMind
					: c.start < contrastAt
						? WHY.contrast
						: WHY.laterMention;
	// "A is nicer than B" / "dallas is worse than austin" / "prefer A to B": one wins, one is out.
	for (let k = 1; k < placeChips.length; k++) {
		const [a, b] = [placeChips[k - 1], placeChips[k]];
		const gap = lower.slice(a.end, b.start);
		if (/[,;.!?]/.test(gap) || LISTED.test(gap)) continue;
		const prefer =
			/\b(?:prefer|rather)\b[^,;.!?]*$/.test(lower.slice(0, a.start)) && /^\s*to\s*$/.test(gap);
		if (!COMPARE_THAN.test(gap) && !COMPARE_BEATS.test(gap) && !prefer) continue;
		const aWins = prefer || COMPARE_BEATS.test(gap) || !COMPARE_WORSE.test(gap);
		want.set((aWins ? a : b).id, 2);
		want.set((aWins ? b : a).id, -1);
		compared.add((aWins ? b : a).id);
	}
	// A list keeps its negation: "avoid dallas and fort worth" excludes both.
	for (let k = 1; k < placeChips.length; k++) {
		const [a, b] = [placeChips[k - 1], placeChips[k]];
		if (
			want.get(a.id)! < 0 &&
			LISTED.test(lower.slice(a.end, b.start)) &&
			!/,/.test(lower.slice(a.end, b.start))
		)
			want.set(b.id, -1);
	}
	for (const c of placeChips) {
		const w = want.get(c.id)!;
		if (w < 0) c.stance = 'exclude';
		else if (w >= 2) c.stance = 'prefer';
	}
	for (const c of placeChips)
		if (c.supersededBy === 'later') {
			c.supersededBy = placeChips.find((n) => n.start > c.start && n.supersededBy !== 'later')?.id;
			c.why = lostWhy(c);
		}
	const listed = (a: Draft, b: Draft) => LISTED.test(lower.slice(a.end, b.start));
	const open = placeChips.filter((c) => !c.supersededBy);
	for (const c of open) if (want.get(c.id)! < 0) [c.supersededBy, c.why] = [c.id, lostWhy(c)];
	const wanted = open.filter((c) => !c.supersededBy);
	const top = Math.max(...wanted.map((c) => want.get(c.id)!));
	const best = wanted.filter((c) => want.get(c.id) === top);
	for (const c of wanted)
		if (want.get(c.id)! < top) [c.supersededBy, c.why] = [best[0].id, lostWhy(c)];
	for (let k = 1; k < best.length; k++) {
		if (!listed(best[k - 1], best[k]))
			for (const p of best.slice(0, k))
				if (!p.supersededBy) [p.supersededBy, p.why] = [best[k].id, lostWhy(p)];
	}
	// "not downtown", "without pool": an unwanted wish is struck too.
	for (const c of chips)
		if (c.dimension && !Object.keys(c.dimension.filter || {}).length && want.get(c.id)! < 0)
			[c.supersededBy, c.why] = [c.id, lostWhy(c)];
	// `price.min` and `price.max` are ends of one field.
	const field = (key: string) => key.split('.')[0];
	const partsOf = (c: Draft) => filterEntries(c.dimension!.filter).map(([key]) => key);
	const explicit = (c: Draft) =>
		c.dimension!.type === 'range' || c.dimension!.type === 'propertyType';
	const filterChips = chips.filter((c) => Object.keys(c.dimension?.filter || {}).length);
	// "new build after 2025": a year bound says what "new" means, so the flag is dropped.
	const yearChip = filterChips.find(
		(c) => (c.dimension!.filter!.year as Range)?.min !== undefined && want.get(c.id)! >= 0,
	);
	if (yearChip)
		for (const c of filterChips)
			if (c.dimension!.filter!.construction)
				[c.supersededBy, c.why] = [yearChip.id, WHY.laterFilter];
	for (const [k, c] of filterChips.entries()) {
		if (c.supersededBy) continue;
		if (want.get(c.id)! < 0 && !replaces.has(c.id)) {
			[c.supersededBy, c.why] = [c.id, lostWhy(c)];
			continue;
		}
		const keys = partsOf(c);
		const later = filterChips.slice(k + 1).find((n) => {
			if (want.get(n.id)! < 0) return false;
			// A typed number or type ("4 bed", "multi-family") beats a word's implied default
			// ("kids" → 3+ beds, "cash flow" → multi family + sort).
			if (explicit(c) && !explicit(n)) return false;
			// Min and max of one field are one filter: "300k-500k, actually up to 450k" → 450k.
			const all = partsOf(n);
			// A range is replaced by a later bound of its field ("300k-500k, actually up to 450k").
			const range = keys.length === 2 && field(keys[0]) === field(keys[1]);
			return range
				? all.some((k) => field(k) === field(keys[0]))
				: keys.every((k) => all.includes(k));
		});
		if (!later) continue;
		const types = c.dimension!.filter!.propertyType as string[] | undefined;
		// "house with an ADU, or a lot": an "or" between two types keeps both.
		if (types && (listed(c, later) || /\bor\b/.test(lower.slice(c.end, later.start)))) {
			// "condo or townhouse": one filter with both types.
			const merged = [
				...new Set([...types, ...(later.dimension!.filter!.propertyType as string[])]),
			];
			later.dimension = {
				...later.dimension!,
				filter: { ...later.dimension!.filter, propertyType: merged },
			};
			continue;
		}
		[c.supersededBy, c.why] = [later.id, WHY.laterFilter];
	}
	const live = chips.filter((c) => !c.supersededBy);
	const places = live.filter((c) => c.kind === 'place');
	const dims = live.filter((c) => c.dimension).map((c) => c.dimension!);
	const ranking = dims.find((d) => d.type === 'ranking');
	// A correction counts only where it became a keyword (a fixed noise word is not shown).
	const inChip = (c: Correction) =>
		chips.some((chip) =>
			(chip.spans || [[chip.start, chip.end]]).some(([a, b]) => c.start >= a && c.end <= b),
		);
	const kept = corrections.filter(inChip);
	let normalized = raw;
	for (const c of [...kept].reverse()) {
		normalized = normalized.slice(0, c.start) + c.corrected + normalized.slice(c.end);
	}
	return {
		rawQuery: raw,
		normalizedQuery: normalized,
		chips: chips as Chip[],
		keywords: live.filter((c) => c.kind !== 'dimension').map((c) => c.label),
		entities: places.map((c) => ({ type: 'place', value: c.label, matched: false })),
		dimensions: dims,
		metrics: live
			.filter((c) => c.metric)
			.map((c) => ({ key: c.metric!.key, label: c.metric!.label, field: c.metric!.field })),
		intent: ranking ? { type: 'ranking', value: ranking.label } : null,
		corrections: kept,
	};
}
