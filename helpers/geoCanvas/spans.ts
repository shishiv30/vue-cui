// Pure leaf: text spans shared by the parser (extract.ts) and the proximity matcher.
import { WANT_CUES } from '../../data/comps/geoCanvasVocab.js';
import { alt } from './regex';

/** Where a "near" target ends: a preposition, a joiner, a first-person verb, punctuation, a digit. */
export const STOP =
	/\s+(?:in|within|around|at|for|with|under|over|and|or|that|which|so|but|like|from|on|to|i|we|my|our|want|wants|wanna|need|needs|looking|hoping|planning|would|will|sort|sorted)\b|[,;.!?…]|\s+\d|$/i;

// Clause breaks. "anything but X" keeps its "but" (it is a negation, not a new clause).
export const CLAUSE = new RegExp(
	`[,;.!?…]|(?<!\\b(?:anything|anywhere|all)\\s)\\b(?:${alt(WANT_CUES.CONTRAST)})\\b`,
	'g',
);

/** Clause ranges [start, end) of a query: the spans the NLP worker scores for sentiment. */
export function clauseSpans(text: string): [number, number][] {
	const spans: [number, number][] = [];
	let a = 0;
	for (const m of text.toLowerCase().matchAll(CLAUSE)) {
		if (m.index! > a) spans.push([a, m.index!]);
		a = m.index! + m[0].length;
	}
	if (text.length > a) spans.push([a, text.length]);
	return spans;
}
