/** winkNLP doc → Tag[] (shared by the NLP worker and the tests). */
import type { Tag } from '../../../../helpers/geoCanvas/extract';
import { clauseSpans } from '../../../../helpers/geoCanvas/spans';

export function tagText(nlp: any, text: string): Tag[] {
	const its = nlp.its;
	const tags: Tag[] = [];
	let at = 0;
	nlp
		.readDoc(text)
		.tokens()
		.each((token: any) => {
			const value = token.out();
			const start = text.indexOf(value, at);
			if (start < 0) return;
			at = start + value.length;
			tags.push({
				start,
				end: at,
				pos: token.out(its.pos),
				lemma: token.out(its.lemma),
				neg: !!token.out(its.negationFlag),
			});
		});
	// Each token carries its clause's sentiment (winkNLP scores sentences, not words).
	for (const [a, b] of clauseSpans(text)) {
		const mood = nlp.readDoc(text.slice(a, b)).out(its.sentiment);
		for (const t of tags) if (t.start >= a && t.start < b) t.mood = mood;
	}
	return tags;
}
