// POI-search inputs as regular users type them (geo canvas /geo).
// poi: parsePoiQuery result. anchor = a named place (workplace); category = a kind of place.
// radiusMiles: "within N miles" > walking (1) > workplace (3) > category default > 3.
// A name with a category word ("Stanford University") is an anchor that also carries the category.
// The name stops at " in ", "within", a comma or the end; extract.ts also drops known places.
// null: no POI intent (the words are a place or a street).
export default [
	// workplace / anchor
	{
		q: 'homes near Google in Mountain View',
		poi: { kind: 'anchor', name: 'google', radiusMiles: 3 },
	},
	{ q: 'close to my work at UCSF', poi: { kind: 'anchor', name: 'ucsf', radiusMiles: 3 } },
	{
		q: 'I want to buy a house closer to my work place,I work in apple',
		poi: { kind: 'anchor', name: 'apple', radiusMiles: 3 },
	},
	{ q: 'i work at google', poi: { kind: 'anchor', name: 'google', radiusMiles: 3 } },
	{ q: 'my wife works for Dell in austin', poi: { kind: 'anchor', name: 'dell', radiusMiles: 3 } },
	{
		q: 'house near my office at Apple Park in Cupertino',
		poi: { kind: 'anchor', name: 'apple park', radiusMiles: 3 },
	},
	{
		q: 'rent near Dell Technologies in Round Rock within 5 miles',
		poi: { kind: 'anchor', name: 'dell technologies', radiusMiles: 5 },
	},
	{
		q: 'condo walking distance to Stanford University',
		poi: {
			kind: 'anchor',
			name: 'stanford university',
			categoryIds: ['university'],
			radiusMiles: 1,
		},
	},
	{
		q: 'short commute to Austin-Bergstrom airport',
		poi: {
			kind: 'anchor',
			name: 'austin bergstrom airport',
			categoryIds: ['airport'],
			radiusMiles: 10,
		},
	},
	// category
	{
		q: 'homes near a gym in Austin TX',
		poi: { kind: 'category', categoryIds: ['gym'], radiusMiles: 1 },
	},
	{
		q: 'walk to grocery store within 1 mile Plano',
		poi: { kind: 'category', categoryIds: ['grocery'], radiusMiles: 1 },
	},
	{
		q: 'near coffee shops and parks in Denver',
		poi: { kind: 'category', categoryIds: ['cafe', 'park'], radiusMiles: 1 },
	},
	{
		q: 'house close to a hospital Houston',
		poi: { kind: 'category', categoryIds: ['hospital'], radiusMiles: 3 },
	},
	{
		q: 'apartment near subway station Brooklyn',
		poi: { kind: 'category', categoryIds: ['transit'], radiusMiles: 1 },
	},
	{
		q: 'homes near a dog park Seattle',
		poi: { kind: 'category', categoryIds: ['dog_park'], radiusMiles: 1 },
	},
	{
		q: 'near the beach San Diego within 2 miles',
		poi: { kind: 'category', categoryIds: ['beach'], radiusMiles: 2 },
	},
	{
		q: 'near Whole Foods Austin',
		poi: { kind: 'category', categoryIds: ['grocery'], name: 'whole foods', radiusMiles: 1 },
	},
	{
		q: 'close to a shopping mall Frisco',
		poi: { kind: 'category', categoryIds: ['mall'], radiusMiles: 3 },
	},
	{
		q: 'near a daycare in Katy',
		poi: { kind: 'category', categoryIds: ['daycare'], radiusMiles: 2 },
	},
	// no POI intent
	{ q: '3 bed homes on Park Ave New York', poi: null },
	{ q: 'homes in Coffee County GA', poi: null },
	{ q: 'good elementary schools in Austin', poi: null },
	{ q: 'condos in Mountain View under 900k', poi: null },
	{ q: 'Beach Haven NJ homes', poi: null },
];

export const placeCases = [
	{ q: 'house near my office at Apple Park Cupertino', places: ['cupertino'], name: 'apple park' },
	{ q: 'homes near Mountain View', places: ['mountain view'], poi: null },
];
