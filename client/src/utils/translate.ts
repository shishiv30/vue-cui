/**
 * On-device translation to English with the browser's built-in AI
 * (`LanguageDetector` + `Translator`, Chrome/Edge 138+). No service, no key.
 * Other browsers: `canTranslate()` is false and callers keep the raw text.
 */

import type { FormEnumOption } from '../components/formEnumOption';

/** Source languages offered in the dropdown; `auto` detects. */
export const TRANSLATE_LANGS: FormEnumOption[] = [
	{ value: 'auto', text: 'Auto' },
	{ value: 'en', text: 'English' },
	{ value: 'es', text: 'Español' },
	{ value: 'zh', text: '中文' },
	{ value: 'ja', text: '日本語' },
	{ value: 'ko', text: '한국어' },
	{ value: 'vi', text: 'Tiếng Việt' },
	{ value: 'fr', text: 'Français' },
	{ value: 'de', text: 'Deutsch' },
	{ value: 'pt', text: 'Português' },
	{ value: 'ru', text: 'Русский' },
	{ value: 'hi', text: 'हिन्दी' },
	{ value: 'ar', text: 'العربية' },
];

const MIN_CONFIDENCE = 0.6;
/** Any letter outside Latin script (CJK, Cyrillic, Arabic…). */
export const NON_LATIN = /[^\p{Script=Latin}\P{L}]/u;
/** A Latin letter with a mark, or Spanish ¿ ¡: maybe not English. */
const MARKED_LATIN = /[¿¡]|[^\P{Script=Latin}a-zA-Z]/u;
/** Words that make a marked text English ("homes near Cañon City"). */
const ENGLISH_WORD =
	/(?<!\p{L})(the|near|around|with|for|and|homes?|houses?|condos?|apartments?|rent|sale|cheap|schools?|county|beds?|bedrooms?|baths?)(?!\p{L})/iu;
/** Writing system or special letter → language. The first match wins, so the narrow rules come first. */
const LETTER_RULES: [RegExp, string][] = [
	[/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'ja'],
	[/\p{Script=Hangul}/u, 'ko'],
	[/\p{Script=Han}/u, 'zh'],
	[/[іїєґ]/iu, 'uk'],
	[/\p{Script=Cyrillic}/u, 'ru'],
	[/[پچژگکیٹڈڑے]/u, ''], // Persian or Urdu, not Arabic: the browser decides
	[/\p{Script=Arabic}/u, 'ar'],
	[/\p{Script=Devanagari}/u, 'hi'],
	[/\p{Script=Hebrew}/u, 'he'],
	[/\p{Script=Thai}/u, 'th'],
	[/\p{Script=Greek}/u, 'el'],
	[/\p{Script=Bengali}/u, 'bn'],
	[/\p{Script=Tamil}/u, 'ta'],
	[/\p{Script=Telugu}/u, 'te'],
	[/[đơư\u1EA0-\u1EF9]/iu, 'vi'],
	[/[ñ¿¡]/iu, 'es'],
	[/[ãõ]/iu, 'pt'],
	[/ß/iu, 'de'],
	[/œ/iu, 'fr'],
];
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

/** Language told by the letters alone; '' when they do not decide it (é, ü…). */
export function guessLang(text: string) {
	return LETTER_RULES.find(([letters]) => letters.test(text))?.[1] || '';
}

/** Auto mode: does the text look like another language? */
export function looksForeign(text: string) {
	return NON_LATIN.test(text) || (MARKED_LATIN.test(text) && !ENGLISH_WORD.test(text));
}

async function detectLang(text: string) {
	if (!('LanguageDetector' in g)) return '';
	const [top] = await (await model('detect', () => g.LanguageDetector.create())).detect(text);
	return top && top.confidence >= MIN_CONFIDENCE ? String(top.detectedLanguage) : '';
}

/**
 * The query in English. `lang` is the dropdown pick; `auto` translates text with foreign letters:
 * the letters name the language, else the browser detects it. Any failure, or English input, returns the raw text.
 */
export async function toEnglishQuery(text: string, lang: string) {
	// One form per letter: full-width, half-width and split accents become the plain ones.
	const clean = text.normalize('NFKC');
	if (lang === 'en' || (lang === 'auto' && !looksForeign(clean))) return clean;
	try {
		const from = lang === 'auto' ? guessLang(clean) || (await detectLang(clean)) : lang;
		if (!from || from === 'en') return text;
		const tr = await model(from, () =>
			g.Translator.create({ sourceLanguage: from, targetLanguage: 'en' }),
		);
		return String(await tr.translate(clean)).trim() || text;
	} catch {
		return text;
	}
}
