import test from 'node:test';
import assert from 'node:assert/strict';
import { guessLang, looksForeign, toEnglishQuery } from '../client/src/utils/translate.ts';

test('guessLang: the letters name the language', () => {
	const cases = {
		旧金山: 'zh',
		'Austin 的房子': 'zh',
		東京の家: 'ja',
		'오스틴 주택': 'ko',
		'дом в Остине': 'ru',
		'будинок у місті Київ': 'uk',
		'منازل في أوستن': 'ar',
		'خانه در تگزاس': '',
		'ऑस्टिन में घर': 'hi',
		'nhà ở Austin giá rẻ': 'vi',
		'¿casas en Austin?': 'es',
		'casas para niños': 'es',
		'casas em São Paulo': 'pt',
		'große Häuser': 'de',
		'maison à Austin': '',
		'homes in Austin': '',
	};
	for (const [text, lang] of Object.entries(cases)) assert.equal(guessLang(text), lang, text);
});

test('looksForeign: English with an accented name stays English', () => {
	for (const text of ['旧金山', 'maison à Austin', '¿casas en Austin?'])
		assert.equal(looksForeign(text), true, text);
	for (const text of ['homes in Austin', '3 beds < $500k', 'homes near Cañon City'])
		assert.equal(looksForeign(text), false, text);
});

test('toEnglishQuery: translates without LanguageDetector, keeps the raw text on failure', async () => {
	const from = [];
	global.Translator = {
		create: async ({ sourceLanguage }) => {
			from.push(sourceLanguage);
			if (sourceLanguage === 'ko') throw new Error('no model');
			return { translate: async () => 'San Francisco' };
		},
	};
	try {
		assert.equal(await toEnglishQuery('旧金山', 'auto'), 'San Francisco');
		assert.equal(await toEnglishQuery('오스틴', 'auto'), '오스틴');
		assert.equal(await toEnglishQuery('Ａｕｓｔｉｎ', 'auto'), 'Austin');
		assert.equal(await toEnglishQuery('Nueva York', 'es'), 'San Francisco');
		assert.deepEqual(from, ['zh', 'ko', 'es']);
	} finally {
		delete global.Translator;
	}
});
