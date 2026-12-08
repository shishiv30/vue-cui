/**
 * On-device translation to English with the browser's built-in AI
 * (`LanguageDetector` + `Translator`, Chrome/Edge 138+). No service, no key.
 * Other browsers: `canTranslate()` is false and callers keep the raw text.
 */

/** Source languages offered in the dropdown; `auto` detects. */
export const TRANSLATE_LANGS = [
	{ value: 'auto', label: 'Auto' },
	{ value: 'en', label: 'English' },
	{ value: 'es', label: 'Español' },
	{ value: 'zh', label: '中文' },
	{ value: 'ja', label: '日本語' },
	{ value: 'ko', label: '한국어' },
	{ value: 'vi', label: 'Tiếng Việt' },
	{ value: 'fr', label: 'Français' },
	{ value: 'de', label: 'Deutsch' },
	{ value: 'pt', label: 'Português' },
	{ value: 'ru', label: 'Русский' },
	{ value: 'hi', label: 'हिन्दी' },
	{ value: 'ar', label: 'العربية' },
];

const MIN_CONFIDENCE = 0.6;
/** Any letter outside Latin script (CJK, Cyrillic, Arabic…). */
const NON_LATIN = /[^\p{Script=Latin}\P{L}]/u;
const g = globalThis as any;

/** Created once per key; a failed create is dropped so the next call retries. */
const models = new Map<string, Promise<any>>();
function model(key: string, create: () => Promise<any>) {
	if (!models.has(key)) models.set(key, create());
	return models.get(key)!.catch((err) => {
		models.delete(key);
		throw err;
	});
}

export function canTranslate() {
	return 'Translator' in g;
}

async function detectLang(text: string) {
	if (!('LanguageDetector' in g)) return '';
	const [top] = await (await model('detect', () => g.LanguageDetector.create())).detect(text);
	return top && top.confidence >= MIN_CONFIDENCE ? String(top.detectedLanguage) : '';
}

/**
 * The query in English. `lang` is the dropdown pick; `auto` translates only non-Latin text
 * (detected language). Any failure, or English input, returns the raw text.
 */
export async function toEnglishQuery(text: string, lang: string) {
	if (lang === 'en' || (lang === 'auto' && !NON_LATIN.test(text))) return text;
	try {
		const from = lang === 'auto' ? await detectLang(text) : lang;
		if (!from || from === 'en') return text;
		const tr = await model(from, () =>
			g.Translator.create({ sourceLanguage: from, targetLanguage: 'en' }),
		);
		return String(await tr.translate(text)).trim() || text;
	} catch {
		return text;
	}
}
