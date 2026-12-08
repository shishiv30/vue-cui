/**
 * Main-thread side of the NLP worker. The worker (and the ~1 MB model) loads on first use;
 * `tagQuery` resolves null when the worker fails or is slow, and the rules run without tags.
 */
import type { Tag } from '../../../../helpers/geoCanvas/extract';

let worker: Worker | null = null;
let failed = false;
let seq = 0;
const waiting = new Map<number, (tags: Tag[] | null) => void>();

/** Start loading the worker (call on focus / first key, so it is warm by the first query). */
export function warmNlp() {
	if (worker || failed || typeof Worker === 'undefined') return;
	try {
		worker = new Worker(new URL('./nlpWorker.ts', import.meta.url), { type: 'module' });
		worker.onmessage = (e) => {
			waiting.get(e.data.id)?.(e.data.tags || null);
			waiting.delete(e.data.id);
		};
		worker.onerror = (e) => {
			console.error('[geoCanvas] nlp worker failed', e.message);
			failed = true;
			waiting.forEach((done) => done(null));
			waiting.clear();
		};
	} catch {
		failed = true;
	}
}

export function tagQuery(text: string, timeoutMs = 4000): Promise<Tag[] | null> {
	warmNlp();
	if (!worker || failed) return Promise.resolve(null);
	const id = ++seq;
	return new Promise((resolve) => {
		const timer = setTimeout(() => {
			waiting.delete(id);
			resolve(null);
		}, timeoutMs);
		waiting.set(id, (tags) => {
			clearTimeout(timer);
			resolve(tags);
		});
		worker!.postMessage({ id, text });
	});
}
