import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';

// Place intent: like vs don't like, decisions, lists (notes/geo-canvas-vocab-rounds.md round 23).
// [query, live place paths ('|', sorted; 'none'; a trailing '?' skips the check), excluded paths or null]
const CASES = [
	// Contrast: the clause after the break word decides
	['austin is nice, however dallas is cheaper', 'tx/dallas', null],
	['i liked austin, anyway show me dallas', 'tx/dallas', null],
	['austin looked good, somehow i prefer dallas', 'tx/dallas', null],
	['i wanted austin but dallas', 'tx/dallas', null],
	['austin, though dallas might work', 'tx/dallas', null],
	['austin is great yet dallas is more affordable', 'tx/dallas', null],
	['i love austin, that said dallas is cheaper', 'tx/dallas', null],
	['austin, on the other hand dallas', 'tx/dallas', null],
	['dallas is cheap, nevertheless i want austin', 'tx/austin', null],
	['i dont like austin, but dallas is ok', 'tx/dallas', 'tx/austin'],
	['not austin anyway, dallas', 'tx/dallas', 'tx/austin'],
	// Comparatives
	['austin is better than dallas', 'tx/austin', 'tx/dallas'],
	['dallas is worse than austin', 'tx/austin', 'tx/dallas'],
	['austin would be better', 'tx/austin', null],
	['dallas or austin, austin would be better', 'tx/austin', null],
	['i prefer austin to dallas', 'tx/austin', 'tx/dallas'],
	['rather austin than dallas', 'tx/austin', 'tx/dallas'],
	['austin beats dallas', 'tx/austin', 'tx/dallas'],
	['austin is nicer than dallas', 'tx/austin', 'tx/dallas'],
	['dallas is not as good as austin', 'tx/austin', 'tx/dallas'],
	['austin is way better', 'tx/austin', null],
	['dallas is the worst, austin', 'tx/austin', 'tx/dallas'],
	['austin is the best', 'tx/austin', null],
	['dallas is less safe than austin', 'tx/austin', 'tx/dallas'],
	['austin > dallas', 'tx/austin', 'tx/dallas'],
	['austin is cheaper than san jose', 'tx/austin', null],
	// Joining: both stay
	['austin or dallas', 'tx/austin|tx/dallas', null],
	['austin and dallas', 'tx/austin|tx/dallas', null],
	['austin as well as dallas', 'tx/austin|tx/dallas', null],
	['either austin or dallas', 'tx/austin|tx/dallas', null],
	['both austin and dallas', 'tx/austin|tx/dallas', null],
	['austin plus dallas', 'tx/austin|tx/dallas', null],
	['neither austin nor dallas', 'none', 'tx/austin|tx/dallas'],
	['austin, dallas or houston', 'tx/austin|tx/dallas|tx/houston', null],
	['house in austin, I dont like buy house in san jose', 'tx/austin', 'ca/san-jose'],
	['house in austin, i dont want to buy a house in san jose', 'tx/austin', 'ca/san-jose'],
	['I do not want to live in san jose, austin is fine', 'tx/austin', 'ca/san-jose'],
	['i hate living in san jose, looking in austin', 'tx/austin', 'ca/san-jose'],
	['not interested in buying in san jose, austin please', 'tx/austin', 'ca/san-jose'],
	['stay away from san jose, austin homes', 'tx/austin', 'ca/san-jose'],
	['i cant afford san jose, austin', 'tx/austin', 'ca/san-jose'],
	['tired of san jose, want austin', 'tx/austin', 'ca/san-jose'],
	['sick of living in san jose', 'none', 'ca/san-jose'],
	['moving from san jose to austin', 'tx/austin', null],
	['leaving san jose for austin', 'tx/austin', null],
	['relocating out of san jose to austin', 'tx/austin', null],
	['i want to buy a house in austin, not san jose', 'tx/austin', 'ca/san-jose'],
	['i like austin more than san jose', 'tx/austin', 'ca/san-jose'],
	['i love austin, san jose is too expensive', 'tx/austin', 'ca/san-jose'],
	['i would like to buy a house in austin', 'tx/austin', null],
	['im looking to buy in austin', 'tx/austin', null],
	['planning to move to austin', 'tx/austin', null],
	['austin over san jose', 'tx/austin', 'ca/san-jose'],
	['austin vs san jose', 'ca/san-jose|tx/austin', null],
	['compare austin and san jose', 'ca/san-jose|tx/austin', null],
	['i dont want a condo in austin', 'tx/austin', null],
	['no condos, houses in austin', 'tx/austin', null],
	['rule out san jose, show austin', 'tx/austin', 'ca/san-jose'],
	['anything but san jose', 'none', 'ca/san-jose'],
	['i wouldnt live in san jose, austin', 'tx/austin', 'ca/san-jose'],
	['san jose is not for me, try austin', 'tx/austin', 'ca/san-jose'],
	['i dislike san jose', 'none', 'ca/san-jose'],
	['skip san jose and show austin', 'tx/austin', 'ca/san-jose'],
	['i like san jose but i dont like the prices, austin then', 'tx/austin', null],
	['we really dont want to be in oakland, berkeley maybe', 'ca/berkeley', 'ca/oakland'],
	['no to oakland', 'none', 'ca/oakland'],
	['dallas no, houston yes', 'tx/houston', 'tx/dallas'],
	['houses in houston not in dallas', 'tx/houston', 'tx/dallas'],
	['avoid dallas and fort worth', 'none', 'tx/dallas|tx/fort-worth'],
	['i will never live in miami again, tampa', 'fl/tampa', 'fl/miami'],
	['looking for a house in denver, i dont like boulder', 'co/denver', 'co/boulder'],
	['i like denver', 'co/denver', null],
	['i dont mind denver', 'co/denver', null],
	['denver is fine, boulder is too expensive', 'co/denver', 'co/boulder'],
	['not too expensive homes in denver', 'co/denver', null],
	['no hoa homes in denver', 'co/denver', null],
	['i want to sell my house in boulder and buy in denver', 'co/denver?', null],
	['seattle is a no, portland', 'or/portland', 'wa/seattle'],
	['i dont want to live near seattle, maybe tacoma', 'wa/tacoma', 'wa/seattle'],
];

// Opinion words only: decided by the winkNLP clause sentiment (tags on), not a cue list.
const MOOD_CASES = [
	['austin is awful, dallas is lovely', 'tx/dallas', 'tx/austin'],
	['dallas was disappointing, try austin', 'tx/austin', 'tx/dallas'],
	['dallas is ugly and boring, houston', 'tx/houston', 'tx/dallas'],
	['crime in dallas is bad, austin', 'tx/austin', 'tx/dallas'],
	['austin seems pleasant, dallas', 'tx/austin', null],
	['austin homes under 300k, dallas is fine', 'tx/dallas', null],
	['no hoa homes in austin', 'tx/austin', null],
	['homes in austin without a pool', 'tx/austin', null],
];

let index;
let nlp;
let tagText;
before(async () => {
	nlp = (await import('wink-nlp')).default((await import('wink-eng-lite-web-model')).default);
	({ tagText } = await import('../client/src/components/geoCanvas/tagger.ts'));
	await initialGeoData();
	index = buildGeoIndex(
		Object.entries(buildGeoPacks(getGeoData())).flatMap(([s, r]) => unpackGeoRows(s, r)),
	);
});

function check(q, tags, live, excluded) {
	const places = extractQuery(q, tags, index).chips.filter((c) => c.kind === 'place');
	const got =
		places
			.filter((c) => !c.supersededBy)
			.map((c) => c.geo.path)
			.sort()
			.join('|') || 'none';
	const how = tags ? 'with tags' : 'rules only';
	if (!live.endsWith('?')) assert.equal(got, live, how);
	if (excluded !== null) {
		const ex = places.filter((c) => c.stance === 'exclude').map((c) => c.geo.path);
		assert.equal(ex.join('|'), excluded, how);
	}
}

// Every cue case holds with and without the NLP tags.
for (const [q, live, excluded] of CASES) {
	test(`intent: ${q}`, () => {
		check(q, null, live, excluded);
		check(q, tagText(nlp, q), live, excluded);
	});
}
for (const [q, live, excluded] of MOOD_CASES) {
	test(`mood: ${q}`, () => check(q, tagText(nlp, q), live, excluded));
}
