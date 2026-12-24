/**
 * The canvas reply: a short, human-sounding message built from the parse and the search outcome.
 * Pure (no DOM), so it is SSR-safe. Wordings live in data/comps/geoReplyTemplates.js (2-3 per case,
 * picked by a hash of the query, so the same query always reads the same).
 * Shape: opener (what we understood) + reason (why) + next step, at most 3 sentences; offline note last.
 */
import { REPLY_TEMPLATES, REPLY_SLOTS } from '../../data/comps/geoReplyTemplates.js';
import { mergeFilter } from '../filter';
import { formatShortNumber } from '../format';
import { WHY, geoLabel, type Chip, type Parsed } from './extract';

export type ReplyTone = 'info' | 'warn' | 'error';
export type ReplyOutcome = {
	/** `navigator.onLine`; default true. */
	online?: boolean;
	/** Geo data is in memory (stored or fresh); default true. */
	geoReady?: boolean;
	/** Places matched by the last search; null while unknown. */
	resultCount?: number | null;
	/** A fetch or the search itself failed. */
	error?: 'network' | 'translate' | null;
	/** The browser refused the user's location. */
	userGeoDenied?: boolean;
	/** A kind of place in a whole state ("gym in Texas") with no point to measure from. */
	needCity?: boolean;
	/** The NLP tagger was not available. */
	nlpFailed?: boolean;
};
/**
 * A piece of a sentence. With `chipId` it is a keyword of the parse (a chip in `parsed.chips`) that
 * the UI shows as a link; `geoPath` is set for a `choice` (the other same-name place to pick).
 */
export type SegmentKind = 'place' | 'filter' | 'poi' | 'metric' | 'choice';
export type Segment = { text: string; chipId?: string; kind?: SegmentKind; geoPath?: string };
export type Reply = {
	tone: ReplyTone;
	/** Plain text of each sentence (the segments joined). */
	sentences: string[];
	/** Each sentence as text and keyword segments. */
	segments: Segment[][];
	keys: string[];
};

const MAX_SENTENCES = 3;
const SEVERITY: Record<ReplyTone, number> = { info: 0, warn: 1, error: 2 };
const CHAT =
	/^\s*(hi|hello|hey|yo|thanks|thank you|good (morning|evening|night)|how are you|who are you|what can you do|help)\b/i;
const VERSUS = /\b(vs\.?|versus|compared?)\b/i;
/** Dimension types that describe the search area or intent, not a listing filter. */
const NOT_FILTER = new Set([
	'school',
	'poi',
	'proximity',
	'radius',
	'midpoint',
	'ranking',
	'geoType',
	'comparison',
]);

/** FNV-1a: the same query always picks the same wording. */
export function hashQuery(text: string) {
	let h = 2166136261;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
	return h;
}

/** "A", "A and B", "A, B and C". */
export function joinList(items: string[]) {
	if (items.length < 2) return items[0] || '';
	return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const money = (n: number) => `$${formatShortNumber(n)}`;
const placeText = (c: Chip) => (c.geo ? geoLabel(c.geo) : c.label);

const ADJECTIVE: Record<string, string> = { belowMedian: 'affordable', aboveMedian: 'high-end' };

/** "Townhouse" -> "townhouses", "Single Family" -> "single-family homes". */
function plural(label: string) {
	const word = label.toLowerCase().replace(/ (family|unit)$/, '-$1');
	if (/-(family|unit)$/.test(word)) return `${word} homes`;
	return /s$/.test(word) ? word : `${word}s`;
}

/** The listing filters as one noun phrase ("affordable 3+ bed townhouses under $500K for rent") and its first chip. */
function filterPhrase(live: Chip[]): { text: string; chip?: Chip } {
	const f: Record<string, any> = {};
	const adjectives: string[] = [];
	const extras: string[] = [];
	let noun = '';
	let first: Chip | undefined;
	for (const c of live) {
		if (c.kind !== 'dimension' || !c.dimension || c.dimension.needs) continue;
		const { type, filter = {}, derive } = c.dimension;
		if (NOT_FILTER.has(type)) continue;
		first ||= c;
		mergeFilter(f, filter);
		if (type === 'propertyType') noun ||= plural(c.label);
		else if (derive && ADJECTIVE[derive]) adjectives.push(ADJECTIVE[derive]);
		else if (type === 'flag' || type === 'intent') extras.push(`with ${c.label.toLowerCase()}`);
	}
	const size = [f.bed?.min && `${f.bed.min}+ bed`, f.bath?.min && `${f.bath.min}+ bath`].filter(
		Boolean,
	);
	const tail = [
		f.price?.min && `over ${money(f.price.min)}`,
		f.price?.max && `under ${money(f.price.max)}`,
		...extras,
		f.propertyStatus === 'rental' && 'for rent',
	].filter(Boolean);
	if (!adjectives.length && !size.length && !noun && !tail.length) return { text: '' };
	const text = [...new Set(adjectives), size.join(', '), noun || 'homes', ...tail]
		.filter(Boolean)
		.join(' ');
	return { text, chip: first };
}

export const describeFilters = (live: Chip[]) => filterPhrase(live).text;

const kindOf = (c: Chip): SegmentKind =>
	c.kind === 'place' ? 'place' : c.kind === 'metric' ? 'metric' : 'filter';
const link = (text: string, c: Chip, kind: SegmentKind = kindOf(c)): Segment => ({
	text,
	chipId: c.id,
	kind,
});
/** "A", "A and B", "A, B and C" as segments (joined text equals `joinList`). */
function linkList(items: Segment[]): Segment[] {
	const out: Segment[] = [];
	items.forEach((it, i) => {
		if (i) out.push({ text: i === items.length - 1 ? ' and ' : ', ' });
		out.push(it);
	});
	return out;
}

/** A flipped range (min above max) among the live filters. */
function hasConflict(live: Chip[]) {
	const f: Record<string, any> = {};
	for (const c of live) mergeFilter(f, c.dimension?.filter);
	return (
		(f.price?.min && f.price.max && f.price.min > f.price.max) ||
		(f.bed?.min && f.bed.max && f.bed.min > f.bed.max)
	);
}

type Links = Record<string, Segment[]>;
type Pick = { key: string; slots: Record<string, string>; links: Links };

/**
 * A line with its slots filled, as plain and keyword segments. The first letter is capitalized.
 * `[[words:slot]]` makes plain words a keyword with the slot's link (no link → plain words).
 */
function render(line: string, slots: Record<string, string>, links: Links): Segment[] {
	const out: Segment[] = [];
	const add = (seg: Segment) => {
		if (!seg.text) return;
		const last = out[out.length - 1];
		if (last && !last.chipId && !seg.chipId) last.text += seg.text;
		else out.push({ ...seg });
	};
	for (const part of line.split(/(\{\w+\}|\[\[[^\]]+:\w+\]\])/)) {
		// "[[here are homes around them:poi]]": plain words that open the same link as {poi}.
		const linked = /^\[\[([^\]]+):(\w+)\]\]$/.exec(part);
		if (linked) {
			const key = links[linked[2]]?.find((x) => x.chipId);
			add(key ? { ...key, text: linked[1] } : { text: linked[1] });
			continue;
		}
		const name = /^\{(\w+)\}$/.exec(part)?.[1];
		if (!name) add({ text: part });
		else {
			const segs = links[name];
			const value = slots[name] ?? '';
			if (segs && segs.map((x) => x.text).join('') === value) segs.forEach(add);
			else add({ text: value });
		}
	}
	if (out[0]) out[0].text = out[0].text.charAt(0).toUpperCase() + out[0].text.slice(1);
	return out;
}

/** Which opener / reason / next step apply, with the slot values each needs. */
function plan(parsed: Parsed, outcome: ReplyOutcome) {
	const live = parsed.chips.filter((c) => !c.supersededBy);
	const places = live.filter((c) => c.kind === 'place');
	const lost = parsed.chips.filter((c) => c.why === WHY.compare);
	const excluded = parsed.chips.filter((c) => c.stance === 'exclude' && c.supersededBy);
	const dims = live.filter((c) => c.dimension);
	const dimOf = (type: string) => dims.find((c) => c.dimension!.type === type);
	const { text: filters, chip: filterChip } = filterPhrase(live);
	// A place added at run time (the user's city, an anchor, a school's city): the query named none.
	const typed = places.filter((c) => !/^place:(user|anchor|school):/.test(c.id));
	const names = places.map(placeText);
	const slots: Record<string, string> = {
		place: names[0] || '',
		places: joinList(names),
		filters,
		excluded: joinList(excluded.map(placeText)),
		count: String(outcome.resultCount ?? ''),
		unsupported: '',
		metric: '',
		orig: '',
		fixed: '',
		alt: '',
		poi: '',
		miles: '',
	};
	const links: Links = {
		place: places[0] ? [link(names[0], places[0])] : [],
		places: linkList(places.map((c) => link(placeText(c), c))),
		excluded: linkList(excluded.map((c) => link(placeText(c), c))),
		filters: filterChip ? [link(filters, filterChip, 'filter')] : [],
	};
	const near = dims.find((c) => c.dimension!.derive === 'userLocation');
	const poi = dims.find((c) => c.dimension!.poi);
	const school = dimOf('school');
	if (school) links.school = [link('', school)];
	const radius = dimOf('radius');
	const metric = live.find((c) => c.metric);
	if (poi?.dimension?.poi) {
		const raw = (
			poi.dimension.poi.name || poi.label.replace(/^Near /, '').replace(/ · .*$/, '')
		).toLowerCase();
		// Only a short, clean name reads well; anything else becomes "places".
		const clash = places.some((c) =>
			[c.geo?.name, c.geo?.state, c.label].some((t) => t && raw.includes(t.toLowerCase())),
		);
		slots.poi = /^[a-z][a-z' &-]{2,24}$/.test(raw) && !clash ? raw : 'the places you mentioned';
		links.poi = [link(slots.poi, poi, 'poi')];
	}
	if (radius?.dimension?.miles) slots.miles = String(radius.dimension.miles);
	if (metric) {
		slots.metric = metric.label.toLowerCase();
		links.metric = [link(slots.metric, metric, 'metric')];
	}

	const changed = parsed.chips.find((c) => c.why === WHY.changeOfMind && c.kind === 'place');
	let opener: Pick | null = null;
	const open = (key: string, extra: Record<string, string> = {}, more: Links = {}) =>
		(opener = { key, slots: { ...slots, ...extra }, links: { ...links, ...more } });
	const bare = !names.length;
	if (lost.length && names.length) {
		const all = [...places, ...lost];
		open(
			'compare',
			{ places: joinList(all.map(placeText)) },
			{ places: linkList(all.map((c) => link(placeText(c), c))) },
		);
	} else if (names.length > 1 && VERSUS.test(parsed.rawQuery)) open('compare');
	else if (excluded.length && names.length) open('exclude');
	else if (changed && names.length)
		open('change', { orig: changed.label }, { orig: [link(changed.label, changed)] });
	else if (dimOf('midpoint') && names.length > 1) open('midpoint');
	else if (poi && !bare && !outcome.needCity) open('poi');
	else if (radius && !bare) open('travel');
	else if (school && !bare) open('school');
	// A POI or school with no place and no location: ask, never guess.
	else if (bare && (poi || school)) open('needLocation');
	else if (near) open('nearMe');
	else if (names.length > 1) open('multi');
	else if (metric && !bare) open('metric');
	else if (dimOf('ranking') && !bare) open('ranking');
	else if (dimOf('geoType') && !bare) open('geoType');
	else if (typed.length && filters) open('placeFilters');
	else if (typed.length) open('place');
	else if (names.length && filters) open('filtersOnly');
	else if (names.length) open('place');
	else open('needPlace');

	// Reason: the first that applies.
	let reason: Pick | null = null;
	const why = (key: string, extra: Record<string, string>, more: Links = {}) =>
		(reason = { key, slots: { ...slots, ...extra }, links: { ...links, ...more } });
	const choice = places.find((c) => (c.choices?.length || 0) > 1 && c.why === WHY.ambiguous);
	const typo = parsed.chips.find(
		(c) => c.why === WHY.typo && c.kind === 'place' && !c.supersededBy && !c.original.includes('…'),
	);
	const guess = places.find((c) => c.level === 'guessed' && !(c.choices?.length || 0));
	const later = parsed.chips.find(
		(c) =>
			c.supersededBy && [WHY.laterFilter, WHY.laterMention, WHY.contrast].includes(c.why as any),
	);
	const unsupported = dims.filter(
		(c) => c.dimension!.needs && c.dimension!.derive !== 'userLocation',
	);
	if (hasConflict(live)) why('conflict', {});
	else if (outcome.needCity) why('needCity', {});
	else if (near && outcome.userGeoDenied) why('locationDenied', {});
	else if (choice) {
		const other = choice.choices!.find((g) => g.path !== choice.geo?.path);
		if (other) {
			const name = choice.geo?.name || choice.original;
			why(
				'ambiguous',
				{ orig: name, alt: geoLabel(other) },
				{
					orig: [link(name, choice)],
					alt: [{ text: geoLabel(other), chipId: choice.id, kind: 'choice', geoPath: other.path }],
				},
			);
		}
	} else if (typo)
		why('fuzzy', { orig: typo.original, fixed: typo.label }, { fixed: [link(typo.label, typo)] });
	else if (guess)
		why(
			'guessed',
			{ orig: guess.original, place: placeText(guess) },
			{ place: [link(placeText(guess), guess)] },
		);
	else if (later) {
		const win = parsed.chips.find((c) => c.id === later.supersededBy);
		if (win && win.label !== later.label)
			why(
				'superseded',
				{ orig: later.label, fixed: win.label },
				{ orig: [link(later.label, later)], fixed: [link(win.label, win)] },
			);
	}
	if (!reason && unsupported.length) {
		const some = unsupported.slice(0, 2);
		why(
			'unsupported',
			{ unsupported: joinList(some.map((c) => c.label.toLowerCase())) },
			{ unsupported: linkList(some.map((c) => link(c.label.toLowerCase(), c))) },
		);
	}
	const isAsking = ['needPlace', 'needLocation'].includes(opener!.key);
	if (isAsking) reason = null;

	// Next step (not for a reply that asks for a place).
	let next: Pick | null = null;
	const count = outcome.resultCount;
	if (isAsking) next = null;
	else if (count === 0) next = { key: 'resultNone', slots, links };
	else if (count != null && count >= 3) next = { key: 'resultMany', slots, links };
	else if (count != null && typed.length > count) next = { key: 'resultFew', slots, links };
	else if (outcome.nlpFailed) next = { key: 'nlpFailed', slots, links };
	return { opener: opener!, reason, next };
}

/**
 * Build the reply for a query. `parsed` is null when nothing was parsed (empty input or a failure).
 * Every sentence is non-empty; `keys` lists the case keys used (tests and the eval read them).
 */
export function buildReply(
	parsed: Parsed | null,
	rawQuery: string,
	outcome: ReplyOutcome = {},
): Reply {
	const o: ReplyOutcome = { online: true, geoReady: true, ...outcome };
	const seed = rawQuery.trim().toLowerCase();
	const picks: Pick[] = [];
	const say = (key: string, slots: Record<string, string> = {}) =>
		picks.push({ key, slots, links: {} });
	const offline = o.online === false;

	if (!rawQuery.trim()) say('empty');
	else if (o.error === 'translate') say('translate');
	else if (o.error === 'network' && !offline) say('network');
	else if (!o.geoReady && !offline) say('geoLoading');
	else if (!parsed) say('nothing');
	else if (!parsed.chips.length) say(CHAT.test(rawQuery) ? 'chat' : 'nothing');
	else {
		const unmatched = parsed.chips.find((c) => c.kind === 'place' && !c.supersededBy && !c.geo);
		if (o.resultCount === 0 && unmatched) say('unknownPlace', { orig: unmatched.original });
		else {
			const { opener, reason, next } = plan(parsed, o);
			picks.push(opener);
			if (reason) picks.push(reason);
			if (next) picks.push(next);
		}
	}
	if (offline) {
		// Room for the offline note: it replaces the last extra sentence.
		while (picks.length >= MAX_SENTENCES) picks.pop();
		picks.push({ key: o.geoReady ? 'offlineCached' : 'offlineEmpty', slots: {}, links: {} });
	}
	let tone: ReplyTone = 'info';
	const used = picks.slice(0, MAX_SENTENCES);
	const segments = used.map((p) => {
		const t = REPLY_TEMPLATES[p.key as keyof typeof REPLY_TEMPLATES];
		if (SEVERITY[t.tone as ReplyTone] > SEVERITY[tone]) tone = t.tone as ReplyTone;
		const line = t.lines[hashQuery(`${seed}|${p.key}`) % t.lines.length];
		return render(line, p.slots, p.links);
	});
	return {
		tone,
		sentences: segments.map((segs) => segs.map((x) => x.text).join('')),
		segments,
		keys: used.map((p) => p.key),
	};
}

export { REPLY_TEMPLATES, REPLY_SLOTS };
