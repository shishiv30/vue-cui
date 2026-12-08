/** Web Worker: part-of-speech tags and negation flags for a query (winkNLP, English lite model). Loaded lazily. */
import winkNLP from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import { tagText } from './tagger';

const nlp = winkNLP(model);

self.onmessage = (e: MessageEvent<{ id: number; text: string }>) => {
	const { id, text } = e.data;
	try {
		self.postMessage({ id, tags: tagText(nlp, text) });
	} catch (err) {
		self.postMessage({ id, error: String(err) });
	}
};
