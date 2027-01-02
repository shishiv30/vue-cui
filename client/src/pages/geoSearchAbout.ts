/** Slide copy for `/about/geosearch`. Short lines for a live talk. */

export type AboutLink = { href: string; text: string };

export type AboutQa = { q: string; a: string };

export type AboutSlide = {
	id: string;
	/** Short subtitle above the title. */
	kicker?: string;
	title: string;
	/** What the picture shows, read in place of the drawing. */
	visual: string;
	lead?: string;
	/** Small footnote under the picture. */
	note?: string;
	/** Short words for what the step does. */
	steps?: string[];
	/** Core source functions of the step. */
	functions?: string[];
	example?: { input: string; output: string };
	qa?: AboutQa[];
	links?: AboutLink[];
};

export const GEO_SEARCH_SLIDES: AboutSlide[] = [
	{
		id: 'title',
		kicker: 'What it does',
		title: 'Place search on your device',
		visual:
			'Three columns: you, place search and property search. You ask by keyboard or voice: 3 bed homes in austin under 500k. Place search turns the words into Austin, TX, 3+ beds and up to $500K, in your browser. The link goes to property search and homes come back to you.',
		lead: 'One simple search box for anyone. Any page can use it; here it finds homes.',
	},
	{
		id: 'device',
		kicker: 'Runs on your device',
		title: 'Lose the network. Keep searching.',
		visual:
			'Three columns: you, your browser and a static server. First, data packs are synced from the server to the browser disk: places for all states, then schools and local spots by state. Next, the connection is cut and the server turns grey. Then you keep typing, and the CPU and saved data send the result back.',
		lead: 'Synced data still works with no network.',
		note: 'Listings and states you have not downloaded still need the network.',
	},
	{
		id: 'flow',
		kicker: 'The big picture',
		title: 'From your words to a link',
		visual:
			'Input becomes keywords. Each keyword is a place, a filter or a metric. The winning place becomes a link.',
		lead: 'Every step uses the same words: input, keyword, place, filter, metric, winner, link.',
	},
	{
		id: 'load',
		kicker: 'Load the data',
		title: 'Data saved on your device',
		visual:
			'Data files are checked for updates and saved on the device: places for all states, schools and local spots by state.',
		lead: 'Places for all states; schools and local spots by state when needed.',
		steps: ['download', 'check updates', 'save'],
		functions: ['syncGeo', 'syncSchools', 'syncPois'],
	},
	{
		id: 'input',
		kicker: 'Input',
		title: 'Type or talk, get one sentence',
		visual: 'What you type or say, in any language, becomes an input sentence in English.',
		lead: 'Translation needs Chrome or Edge 138+; typos are fixed when words are read.',
		steps: ['type or talk', 'translate', 'fix typos'],
		functions: ['toEnglishQuery', 'correctWord'],
	},
	{
		id: 'bench',
		kicker: 'Keyword',
		title: 'Keep keywords, drop extra words',
		visual:
			'The input sentence is split into words. Extra words drop out and keywords go to the keyword list.',
		lead: 'Rules keep only useful words, each with a label.',
		steps: ['split words', 'label words', 'drop extra words'],
		functions: ['tagQuery', 'extractQuery'],
	},
	{
		id: 'filters',
		kicker: 'Filter',
		title: 'Keywords become filters',
		visual:
			'A keyword is matched with word lists and patterns, checked against the allowed filters, and becomes a filter.',
		lead: 'Only allowed filters get through.',
		steps: ['match', 'check', 'allowed only'],
		functions: ['extractQuery', 'benchChips'],
	},
	{
		id: 'metric',
		kicker: 'Metric',
		title: 'Keywords that ask about a place',
		visual:
			'A metric keyword reads a fact about the place and shows it first. High or low home value becomes a price filter.',
		lead: 'A metric is a number about a place, such as home value or rent.',
		steps: ['spot it', 'look up', 'show first', 'make filter'],
		functions: ['extractQuery', 'benchChips', 'buildFilterLinks'],
	},
	{
		id: 'kind',
		kicker: 'Place',
		title: 'Clue words pick the place type',
		visual: 'Clue words sort a place keyword into workplace, school, local spot, or city or zip.',
		lead: 'Long names keep their words together.',
		steps: ['keep names whole', 'read clues', 'pick type'],
		functions: ['extractQuery', 'parseSchoolQuery', 'parsePoiQuery'],
	},
	{
		id: 'find',
		kicker: 'Place',
		title: 'Find the name, then the bigger area',
		visual:
			'A place keyword is looked up in a name list, scored, and linked to its bigger areas. Otherwise: ask, use your city, or no search.',
		lead: 'A direct name lookup, then a score; two close names mean it asks.',
		steps: ['look up', 'score', 'widen area'],
		functions: ['searchGeoCandidatesByWords', 'searchParentsByGeo', 'addRuntimePlace'],
	},
	{
		id: 'winner',
		kicker: 'Winner',
		title: 'When places conflict, one wins',
		visual:
			'Two conflicting places are judged by what you wish, then by order. One is struck out and one wins.',
		lead: 'Your wishes count first, then the later place; listed places both stay.',
		steps: ['read wishes', 'compare', 'pick'],
		functions: ['wantOf', 'pickGeoMentions'],
	},
	{
		id: 'link',
		kicker: 'Link',
		title: 'Place plus filters makes a link',
		visual: 'A place gives a place path. It joins the filters into one link.',
		lead: 'Reading your words ends here; listings come from the property service.',
		steps: ['combine', 'build link', 'open'],
		functions: ['buildFilterLinks', 'getCanvasLinks'],
	},
	{
		id: 'learn',
		kicker: 'Learning',
		title: 'Votes and clicks make it better',
		visual:
			'Votes are saved, reviewed and used to fix words. Clicks move a place up on this device.',
		lead: 'Live search calls no AI agent; a person marks a report fixed.',
		steps: ['vote', 'review', 'move up'],
		functions: ['rememberPick', 'geoPrior'],
	},
	{
		id: 'demo',
		kicker: 'Demo',
		title: 'Try a sentence, then open the link',
		visual: 'A sentence is typed, then the property link appears.',
		lead: 'Everyday-word search lives on the search canvas, not the header.',
		example: {
			input: '3 bed homes in austin under 500k',
			output: '/property/tx/austin?price=_500000&bed=3_',
		},
		links: [{ href: '/geo', text: 'Run the demo' }],
	},
	{
		id: 'benefits',
		kicker: 'Benefits',
		title: 'Cheap to run, hard to abuse, able to learn',
		visual: 'Three pillars: no AI fees, fixed words, learns from votes.',
		lead: 'No special chips, no made-up text, no AI agent during search.',
	},
	{
		id: 'tech',
		kicker: 'Tech',
		title: 'Small parts, each with one job',
		visual: 'Six groups of tech: input, language, data, app, offline, and quality.',
	},
	{
		id: 'qa',
		kicker: 'Q&A',
		title: 'Questions people ask first',
		visual: 'Four question cards with their answers.',
		qa: [
			{
				q: 'Is this ChatGPT for homes?',
				a: 'No. It matches a sentence to known places and filters.',
			},
			{
				q: 'Does it work offline?',
				a: 'After the first download, reading and matching run on your device. Listings need the network.',
			},
			{ q: 'Can it invent a place?', a: 'No. Unknown names find nothing, or it asks.' },
			{
				q: 'Why call it AI?',
				a: 'It understands everyday words from a fixed list. The technical term is closed-vocabulary NLU.',
			},
		],
		links: [
			{ href: '/geo', text: 'Try geo search' },
			{ href: '/document', text: 'Back to Document' },
		],
	},
];
