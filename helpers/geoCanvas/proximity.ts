// Pure: one matcher for every "near" phrase (school, workplace, near me, POI).
// Cue words: PROXIMITY_CUES in data/comps/geoCanvasVocab.js. Spec: docs/geo-data.md, parser rules.
import { PROXIMITY_CUES, TRAVEL_CUES } from '../../data/comps/geoCanvasVocab.js';
import { schoolTargetAt } from '../schoolSearch';
import { alt } from './regex';
import { STOP, clauseSpans } from './spans';

/** school: a named school. work: an employer (anchor). self: the user's own place (Near Me). poi: the rest. */
type ProxKind = 'school' | 'work' | 'self' | 'poi';
export type ProxHit = {
	kind: ProxKind;
	/** Span of the cue ("near", "i work at"). */
	cue: [number, number];
	/** Span of what the cue points at. */
	target: [number, number];
	/** The user does not want it ("not near me"): it claims its words but triggers nothing. */
	neg: boolean;
	/** The cue is a weak one ("around", "by"): it points at a kind of place, never a bare name. */
	weak: boolean;
	/** Lowercase school name words, or the employer text. */
	name?: string;
};

const PREP = 'at|in|for|with|by';
const SCOPED = new Set(PROXIMITY_CUES.scoped);
const WEAK = new Set(PROXIMITY_CUES.weak);
// "10 minutes from", "a 20 minute drive to": the travel path reads the time itself.
const TRAVEL_OF = '(?:minutes?|mins?|hours?|drive|ride)\\s+(?:from|to|of)';
const CUE = new RegExp(
	`\\b(?:${alt([...PROXIMITY_CUES.near, ...PROXIMITY_CUES.scoped])}|${TRAVEL_OF})\\b`,
	'g',
);
// "i work at", "my wife works for", "job at", "my office is in", "i'm a nurse at".
const JOB = PROXIMITY_CUES.employer.filter((p) => /\s(?:at|with)$/.test(p));
const VERB = PROXIMITY_CUES.employer.filter((p) => !JOB.includes(p));
// "works", "employed" need a subject ("my wife works for Dell"); "i work" carries its own.
const OWN_VERB = VERB.filter((p) => /^(?:i|we)\s/.test(p));
const EMPLOYER = new RegExp(
	`\\b(?:(?:${alt(OWN_VERB)}|(?:i|we|he|she|they|(?:my|our)\\s+[a-z]+)(?:\\s+(?:m|am|are|is|re))?\\s+(?:${alt(VERB)}))\\s+(?:${PREP})` +
		`|${alt(JOB)}|(?:${alt(PROXIMITY_CUES.work)})\\s+(?:is\\s+(?:${PREP})|at|in)` +
		`|work\\s+(?:at|in)` +
		`|(?:i m|i am|we re|we are)\\s+an?\\s+[a-z]+\\s+(?:at|with))\\s+`,
	'g',
);
const SELF = new RegExp(`^(?:${alt(PROXIMITY_CUES.self)})\\b`);
const WORK = new RegExp(`^(?:${alt(PROXIMITY_CUES.work)})\\b`);
const MODE = new RegExp(
	`^(?:${alt(TRAVEL_CUES.modes.flatMap((m: { words: string[] }) => m.words))})\\b`,
);

/**
 * Every cue in the query with what it points at, in text order. `wantAt(a, b)` is the parser's
 * want score of a span (< 0 means not wanted): negation reuses it, there is no list of its own.
 * Order of kinds: school > work (employer) > self (work place, "me") > poi.
 */
export function proximityHits(
	raw: string,
	lower: string,
	wantAt: (start: number, end: number, mood?: boolean) => number,
): ProxHit[] {
	const clauses = clauseSpans(raw);
	const clauseEnd = (at: number) =>
		clauses.find(([a, b]) => at >= a && at < b)?.[1] ?? lower.length;
	type Cand = { s: number; e: number; employer: boolean; text: string };
	const cands: Cand[] = [];
	for (const [re, employer] of [
		[CUE, false],
		[EMPLOYER, true],
	] as const)
		for (const m of lower.matchAll(re))
			cands.push({ s: m.index!, e: m.index! + m[0].length, employer, text: m[0] });
	cands.sort((a, b) => a.s - b.s || b.e - a.e);
	const hits: ProxHit[] = [];
	// Reads the target of cue `cue` of candidate `i`. Returns the next cue when a list joiner
	// hands the same cue on ("close to me and a gym"), else null.
	const read = (i: number, c: Cand, cue: [number, number]): [number, number] | null => {
		let from = cue[1];
		while (lower[from] === ' ') from++;
		// One hit per target: "i work at Austin High School" is read once.
		if (
			hits.some(
				(h) =>
					h.target[0] === from ||
					(cue[0] >= h.cue[0] && cue[0] < h.target[1] && !(c.employer && h.kind === 'self')),
			)
		)
			return null;
		const rest = lower.slice(from);
		// "around 700k", "by transit" are not cues.
		if (WEAK.has(c.text) && (/^\$?\d/.test(rest) || (c.text === 'by' && MODE.test(rest))))
			return null;
		// The target ends at the next cue, the clause end, or a STOP word.
		const limit = () => {
			let k = i + 1;
			while (k < cands.length && cands[k].s < from) k++;
			return Math.min(clauseEnd(cue[0]), cands[k]?.s ?? lower.length);
		};
		const make = (kind: ProxKind, target: [number, number], name?: string): ProxHit => ({
			kind,
			cue,
			target,
			// Only a real "not" negates a near phrase: the sentiment score of its clause does not
			// ("closer to lower office" scores negative for the word "lower").
			neg: wantAt(cue[0], target[1], false) < 0,
			weak: WEAK.has(lower.slice(...cue)),
			name,
		});
		const school = schoolTargetAt(lower, from);
		if (school) {
			hits.push(make('school', [school.start, school.end], school.name.join(' ')));
			return null;
		}
		const own = (SELF.exec(rest) || WORK.exec(rest))?.[0];
		if (own) {
			hits.push(make('self', [from, from + own.length]));
			// "close to me and a gym": the list joiner gives the next target the same cue.
			const joiner = /^\s*(?:,\s*)?(?:and|or|&)\s+/.exec(lower.slice(from + own.length, limit()));
			if (!joiner) return null;
			const at = from + own.length + joiner[0].length;
			return [from + own.length + joiner[0].search(/\S/), at];
		}
		if (!c.employer && SCOPED.has(c.text)) return null;
		const max = limit();
		const tail = lower.slice(from, max);
		const stop = tail.search(STOP);
		const end = from + (stop < 0 ? tail.length : stop);
		if (end <= from) return null;
		if (c.employer) hits.push(make('work', [from, end], lower.slice(from, end).trim()));
		else hits.push(make('poi', [from, end]));
		return null;
	};
	for (const [i, c] of cands.entries()) {
		let cue: [number, number] | null = [c.s, c.e];
		while (cue) cue = read(i, c, cue);
	}
	return hits;
}
