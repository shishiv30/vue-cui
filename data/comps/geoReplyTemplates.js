/**
 * Human-style reply wordings for the geo canvas (helpers/geoCanvas/reply.ts).
 * One entry per case key: `role` says where it sits in the reply, `tone` is its severity
 * (info < warn < error), `lines` are 2-3 wordings; one is picked by a hash of the query.
 * Each line is one sentence. Slots: see REPLY_SLOTS. `[[words:slot]]` links plain words like the
 * slot (`[[here are homes around them:poi]]`). English only.
 * Roles: opener (what we understood), reason (why), next (what to do), error (instead of an opener),
 * offline (always last).
 */
export const REPLY_SLOTS = [
	'place',
	'places',
	'filters',
	'orig',
	'fixed',
	'alt',
	'excluded',
	'count',
	'poi',
	'school',
	'miles',
	'metric',
	'unsupported',
];

export const REPLY_TEMPLATES = {
	place: {
		role: 'opener',
		tone: 'info',
		lines: [
			"Here's what I found for {place}.",
			"Here's the information about {place}.",
			'Here are some homes in {place}.',
		],
	},
	placeFilters: {
		role: 'opener',
		tone: 'info',
		lines: [
			"I found some homes that match what you're looking for: {filters} in {place}.",
			"Here's what suits you: {filters} in {place}.",
			'Here are the {filters} I found in {place}.',
		],
	},
	multi: {
		role: 'opener',
		tone: 'info',
		lines: ["Here's what I found for {places}.", "Here's the information about {places}."],
	},
	compare: {
		role: 'opener',
		tone: 'info',
		lines: [
			"Here's {places} side by side.",
			"Here's how {places} compare.",
			'I pulled together {places} so you can compare them.',
		],
	},
	exclude: {
		role: 'opener',
		tone: 'info',
		lines: [
			"Here's {place}, leaving out {excluded}.",
			"Here's the information about {place}, without {excluded}.",
			'Here you go: {place}, and no {excluded}.',
		],
	},
	change: {
		role: 'opener',
		tone: 'info',
		lines: [
			"Here's {place} now that you've moved on from {orig}.",
			"Switching to {place}; here's what I found.",
			'Here you go: {place} instead of {orig}.',
		],
	},
	poi: {
		role: 'opener',
		tone: 'info',
		lines: [
			'I found {poi} near {place}; [[here are homes around them:poi]].',
			'Here are [[homes close to:poi]] {poi} in {place}.',
		],
	},
	school: {
		role: 'opener',
		tone: 'info',
		lines: [
			'Here are the [[top schools:school]] around {place}.',
			'I found [[some schools:school]] near {place} for you.',
		],
	},
	travel: {
		role: 'opener',
		tone: 'info',
		lines: [
			'Here are homes within about {miles} miles of {place}.',
			'I found homes within {miles} miles of {place}, about the trip you described.',
		],
	},
	midpoint: {
		role: 'opener',
		tone: 'info',
		lines: [
			'Here are homes halfway between {places}.',
			'I found the midpoint of {places} and some homes around it.',
		],
	},
	nearMe: {
		role: 'opener',
		tone: 'info',
		lines: [
			'Here are homes close to you.',
			'I found some homes near your location.',
			"Here's what's around you.",
		],
	},
	filtersOnly: {
		role: 'opener',
		tone: 'info',
		lines: [
			"Here are {filters} in {place}, since you didn't name a city.",
			"I used {place} since you didn't name a city; here are {filters}.",
		],
	},
	metric: {
		role: 'opener',
		tone: 'info',
		lines: ["Here's the {metric} for {place}.", 'I found the {metric} information for {place}.'],
	},
	ranking: {
		role: 'opener',
		tone: 'info',
		lines: [
			'Here are the best areas in {place}.',
			'I found some standout places in {place} for you.',
		],
	},
	geoType: {
		role: 'opener',
		tone: 'info',
		lines: ['Here are the cities in {place}.', 'I found the cities of {place} for you to browse.'],
	},
	fuzzy: {
		role: 'reason',
		tone: 'info',
		lines: [
			'I read "{orig}" as {fixed}, just a small typo.',
			'"{orig}" looked like {fixed}; that\'s what I searched.',
			'Your "{orig}" was a little off; I used {fixed}.',
		],
	},
	ambiguous: {
		role: 'reason',
		tone: 'warn',
		lines: [
			"{orig} could also be {alt}; tell me if that's the one you meant.",
			"There's also a {alt}; say the word if you meant that one.",
			'I picked the most likely {orig}, but {alt} is out there too.',
		],
	},
	guessed: {
		role: 'reason',
		tone: 'warn',
		lines: [
			'I wasn\'t sure about "{orig}"; my best guess is {place}.',
			'Best guess for "{orig}" is {place}; tell me if I got it wrong.',
		],
	},
	superseded: {
		role: 'reason',
		tone: 'info',
		lines: ['You first said {orig}, then {fixed}.', '{orig} came first, then you said {fixed}.'],
	},
	unsupported: {
		role: 'reason',
		tone: 'warn',
		lines: [
			"I can't filter by {unsupported} yet; I left it out.",
			"{unsupported} isn't something I can search on yet; the results skip it.",
		],
	},
	conflict: {
		role: 'reason',
		tone: 'warn',
		lines: [
			"Those numbers don't line up, since the minimum is above the maximum; please double-check the range.",
			'Your range looks flipped, with the low end above the high end; please check it.',
		],
	},
	locationDenied: {
		role: 'reason',
		tone: 'warn',
		lines: [
			"I couldn't get your location; allow it in your browser if you want results near you.",
			"Your location isn't available right now; check the permission in your browser to search near you.",
		],
	},
	needCity: {
		role: 'reason',
		tone: 'warn',
		lines: [
			'A whole state is too wide to find the closest ones; add a city.',
			'I need a city in that state to find the closest places.',
		],
	},
	resultMany: {
		role: 'next',
		tone: 'info',
		lines: [
			'Here are {count} matches, each with its own links.',
			'I found {count} matches for you; open the links under each one.',
		],
	},
	resultFew: {
		role: 'next',
		tone: 'info',
		lines: [
			"I only found {count} of those, but here's what I've got.",
			"Just {count} came up; the rest didn't match anything I know.",
		],
	},
	resultNone: {
		role: 'next',
		tone: 'warn',
		lines: [
			'Nothing came up for that yet; try a nearby city or loosen a filter.',
			"I couldn't find a match; try widening the area or dropping a filter.",
		],
	},
	nlpFailed: {
		role: 'next',
		tone: 'info',
		lines: [
			'My word reader was slow to start; I stuck to the basics this time.',
			'I skipped the deeper language check; tricky phrasing may be off.',
		],
	},
	empty: {
		role: 'error',
		tone: 'warn',
		lines: [
			'Tell me what you\'re looking for, like "3 beds under 500k in Austin".',
			'Type a city or a few words and I\'ll find it; something like "condos in Miami" works.',
		],
	},
	nothing: {
		role: 'error',
		tone: 'warn',
		lines: [
			'I couldn\'t catch a place or a filter in that, but "homes in Austin under 500k" is the kind of thing I get.',
			'That one lost me; try a city plus what you want, like "2 bed rentals in Seattle".',
			"Hmm, I didn't find anything to search on there; a city name is a good place to start.",
		],
	},
	chat: {
		role: 'error',
		tone: 'warn',
		lines: [
			"Nice to hear from you, but I'm built for home searches; tell me a city and what you want.",
			'I can only help with finding homes and places; try something like "townhomes in Denver".',
		],
	},
	needPlace: {
		role: 'error',
		tone: 'warn',
		lines: [
			"Tell me which city to look in and I'll take it from there.",
			"I've got your filters but I need a place; try adding a city or a state.",
		],
	},
	needLocation: {
		role: 'error',
		tone: 'warn',
		lines: [
			"Add a city, or allow your location in the browser, and I'll find the closest ones.",
			'I need a starting point; type a city or allow your location in the browser.',
		],
	},
	unknownPlace: {
		role: 'error',
		tone: 'warn',
		lines: [
			'I couldn\'t find a place called "{orig}"; check the spelling or try a nearby city.',
			'"{orig}" didn\'t match any place I know; try the full name or a bigger city nearby.',
		],
	},
	geoLoading: {
		role: 'error',
		tone: 'warn',
		lines: [
			"I'm still loading the place data; give me a moment and try again.",
			'Place data is still on its way; please try again in a few seconds.',
		],
	},
	network: {
		role: 'error',
		tone: 'error',
		lines: [
			'Something went wrong on my side while searching; please try again in a moment.',
			"Sorry, I hit a snag and couldn't finish that search; try again shortly.",
		],
	},
	translate: {
		role: 'error',
		tone: 'error',
		lines: [
			"I couldn't translate that just now; try again or type it in English.",
			"Translation isn't working right now; please type your search in English.",
		],
	},
	offlineCached: {
		role: 'offline',
		tone: 'warn',
		lines: [
			"You're offline right now, so the links may not work yet, though I can still read your search.",
			"Looks like you're offline, so the provided links may not work yet until you're back online.",
			"There's no connection at the moment, so the links might not open yet, but your search still works.",
		],
	},
	offlineEmpty: {
		role: 'offline',
		tone: 'warn',
		lines: [
			"You're offline and I haven't saved place data yet, so I can't search until you reconnect.",
			"There's no connection and nothing's saved on this device yet, so please reconnect to search.",
		],
	},
};
