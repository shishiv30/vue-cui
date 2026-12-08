/** winkNLP doc → Tag[] (shared by the NLP worker and the tests). */
import type { Tag } from '../../../../helpers/geoCanvas/extract';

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
	return tags;
}
