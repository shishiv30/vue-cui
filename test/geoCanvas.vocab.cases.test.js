import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';

// Vocab training cases (notes/geo-canvas-vocab-rounds.md). Phrases come from
// notes/research/geo-canvas-search-phrases.md. Asserts live (not superseded) chips only:
// filter = merged dimension filters (exact), metrics / dims = must be present, places = exact paths.
const CASES = [
	// Round 1: property types
	{ round: 1, q: 'brownstone in brooklyn', filter: { propertyTypes: ['townhouse'] } },
	{ round: 1, q: 'rowhome under 300k', filter: { propertyTypes: ['townhouse'], maxPrice: 300000 } },
	{ round: 1, q: 'patio home in scottsdale', filter: { propertyTypes: ['townhouse'] } },
	{ round: 1, q: 'penthouse in miami', filter: { propertyTypes: ['condo'] }, places: ['fl/miami'] },
	{
		round: 1,
		q: 'bungalow in austin',
		filter: { propertyTypes: ['single_family'] },
		places: ['tx/austin'],
	},
	{
		round: 1,
		q: 'ranch style house in plano',
		filter: { propertyTypes: ['single_family'] },
		places: ['tx/plano'],
	},
	{ round: 1, q: 'tiny house for sale', filter: { propertyTypes: ['mobile'] } },
	{
		round: 1,
		q: 'double wide in ocala',
		filter: { propertyTypes: ['mobile'] },
		places: ['fl/ocala'],
	},
	{
		round: 1,
		q: 'quadplex in denver',
		filter: { propertyTypes: ['multi_family'] },
		places: ['co/denver'],
	},
	{ round: 1, q: 'buildable lot near boise', filter: { propertyTypes: ['land'] } },
	{ round: 1, q: 'log cabin in tennessee', filter: { propertyTypes: ['other'] } },
	// Round 2: listing status
	{ round: 2, q: 'bank owned homes in phoenix', dims: ['distressed'], places: ['az/phoenix'] },
	{ round: 2, q: 'reo properties in detroit', dims: ['distressed'], places: ['mi/detroit'] },
	{
		round: 2,
		q: 'short sale condos in las vegas',
		dims: ['distressed'],
		filter: { propertyTypes: ['condo'] },
	},
	{ round: 2, q: 'pre foreclosure homes in houston', dims: ['distressed'], places: ['tx/houston'] },
	{ round: 2, q: 'auction homes in cleveland', dims: ['distressed'] },
	{
		round: 2,
		q: 'recently sold homes in tampa',
		filter: { searchPropertyStatus: 'INACTIVE' },
		places: ['fl/tampa'],
	},
	{ round: 2, q: 'sold prices in my area', filter: { searchPropertyStatus: 'INACTIVE' } },
	{
		round: 2,
		q: 'open houses this weekend in seattle',
		filter: { isOpenHousesOnly: true },
		places: ['wa/seattle'],
	},
	{
		round: 2,
		q: 'houses for lease in chicago',
		filter: { searchPropertyStatus: 'FOR_RENT', propertyTypes: ['single_family'] },
	},
	{ round: 2, q: 'off market homes in austin', filter: { searchPropertyStatus: 'INACTIVE' } },
	// Round 3: beds/baths phrasing
	{ round: 3, q: 'three bedroom homes in denver', filter: { minBed: 3 } },
	{ round: 3, q: '3br/2ba in boise', filter: { minBed: 3, minBath: 2 } },
	{
		round: 3,
		q: '3 bed 2 bath house in tampa',
		filter: { minBed: 3, minBath: 2, propertyTypes: ['single_family'] },
	},
	{ round: 3, q: '4 bedroom 2.5 bath homes in raleigh', filter: { minBed: 4, minBath: 2.5 } },
	{ round: 3, q: 'at least 4 beds in plano', filter: { minBed: 4 } },
	{ round: 3, q: 'no more than 2 bedrooms in miami', filter: { maxBed: 2 } },
	{ round: 3, q: 'studio apartments in boston', filter: { maxBed: 0, propertyTypes: ['condo'] } },
	{
		round: 3,
		q: 'one bedroom condo in san diego',
		filter: { minBed: 1, propertyTypes: ['condo'] },
	},
	{ round: 3, q: '5+ bedrooms in katy', filter: { minBed: 5 } },
	{ round: 3, q: 'two and a half baths in charlotte', filter: { minBath: 2.5 } },
	{ round: 3, q: '2 to 3 bedrooms in portland', filter: { minBed: 2, maxBed: 3 } },
	{ round: 3, q: '3 bedrooms or more in mesa', filter: { minBed: 3 } },
	{ round: 3, q: 'minimum two bathrooms in reno', filter: { minBath: 2 } },
	{
		round: 3,
		q: 'one and a half bath townhouse in columbus',
		filter: { minBath: 1.5, propertyTypes: ['townhouse'] },
	},
	{ round: 3, q: 'four bed three bath in frisco', filter: { minBed: 4, minBath: 3 } },
	{
		round: 3,
		q: 'single bedroom apartment in nyc',
		filter: { minBed: 1, propertyTypes: ['condo'] },
	},
	// Round 4: price amounts
	{ round: 4, q: 'homes under 300k in austin', filter: { maxPrice: 300000 } },
	{
		round: 4,
		q: 'houses between 300k and 450k in denver',
		filter: { propertyTypes: ['single_family'], minPrice: 300000, maxPrice: 450000 },
	},
	{ round: 4, q: 'homes for sale under $250,000 in tulsa', filter: { maxPrice: 250000 } },
	{ round: 4, q: 'homes over 1 million in dallas', filter: { minPrice: 1000000 } },
	{
		round: 4,
		q: 'condo under 1.2m in miami',
		filter: { maxPrice: 1200000, propertyTypes: ['condo'] },
	},
	{ round: 4, q: 'houses under half a million in phoenix', filter: { propertyTypes: ['single_family'], maxPrice: 500000 } },
	{ round: 4, q: '300-400k homes in boise', filter: { minPrice: 300000, maxPrice: 400000 } },
	{ round: 4, q: 'max 500k in sacramento', filter: { maxPrice: 500000 } },
	{ round: 4, q: 'homes below 200 thousand in memphis', filter: { maxPrice: 200000 } },
	{ round: 4, q: 'at least 800k homes in seattle', filter: { minPrice: 800000 } },
	{
		round: 4,
		q: 'homes from $400k to $600k in raleigh',
		filter: { minPrice: 400000, maxPrice: 600000 },
	},
	{ round: 4, q: 'houses less than 350,000 in tampa', filter: { propertyTypes: ['single_family'], maxPrice: 350000 } },
	{ round: 4, q: '3 bed under 400k in orlando', filter: { minBed: 3, maxPrice: 400000 } },
	{ round: 4, q: 'homes up to $2 million in san jose', filter: { maxPrice: 2000000 } },
	{ round: 4, q: 'homes under 300 grand in akron', filter: { maxPrice: 300000 } },
	{ round: 4, q: 'homes under 1.5 mil in austin', filter: { maxPrice: 1500000 } },
	{ round: 4, q: 'condos $450k-$550k in denver', filter: { minPrice: 450000, maxPrice: 550000, propertyTypes: ['condo'] } },
	{ round: 4, q: 'sub 400k homes in tucson', filter: { maxPrice: 400000 } },
	{ round: 4, q: 'homes under a million in irvine', filter: { maxPrice: 1000000 } },
	{ round: 4, q: 'no more than 600k in fresno', filter: { maxPrice: 600000 } },
	{ round: 4, q: 'homes 400k max in mesa', filter: { maxPrice: 400000 } },
	{ round: 4, q: 'townhomes in the 300s in plano', filter: { minPrice: 300000, maxPrice: 399999, propertyTypes: ['townhouse'] } },
	{ round: 4, q: 'homes under 250 thousand dollars in toledo', filter: { maxPrice: 250000 } },
	{ round: 4, q: 'homes priced below 2m in boston', filter: { maxPrice: 2000000 } },
	// Round 5: down payment / equity (PRICE_CUES, default 20% down).
	{ round: 5, q: 'homes with 80k down in austin', filter: { maxPrice: 400000 } },
	{ round: 5, q: '50k down payment homes in denver', filter: { maxPrice: 250000 } },
	{ round: 5, q: 'houses with $60,000 down in phoenix', filter: { propertyTypes: ['single_family'], maxPrice: 300000 } },
	{ round: 5, q: '100k for a down payment in tulsa', filter: { maxPrice: 500000 } },
	{ round: 5, q: '50k down at 10% in boise', filter: { maxPrice: 500000 } },
	{ round: 5, q: '10 percent down with 40k in mesa', filter: { maxPrice: 400000 } },
	{ round: 5, q: '3.5% down with 14k in memphis', filter: { maxPrice: 400000 } },
	{ round: 5, q: 'put down 40k in akron', filter: { maxPrice: 200000 } },
	{ round: 5, q: '40k saved for down payment in toledo', filter: { maxPrice: 200000 } },
	{ round: 5, q: 'homes with 200k equity in seattle', filter: { maxPrice: 1000000 } },
	{ round: 5, q: 'have 150k in home equity to buy in raleigh', filter: { maxPrice: 750000 } },
	{ round: 5, q: '20% down on a 500k home in tampa', filter: { maxPrice: 500000 } },
	{ round: 5, q: '3 bed with 70k down in orlando', filter: { minBed: 3, maxPrice: 350000 } },
	{ round: 5, q: 'condo 30k down in miami', filter: { propertyTypes: ['condo'], maxPrice: 150000 } },

];

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

for (const c of CASES) {
	test(`r${c.round}: ${c.q}`, () => {
		const live = extractQuery(c.q, null, index).chips.filter((x) => !x.supersededBy);
		const got = live
			.map((x) => `${x.kind}:${x.metric?.key || x.dimension?.value || x.geo?.path}`)
			.join(' | ');
		if (c.filter) {
			const filter = Object.assign({}, ...live.map((x) => x.dimension?.filter || {}));
			assert.deepEqual(filter, c.filter, got);
		}
		for (const key of c.metrics || []) {
			assert.ok(
				live.some((x) => x.metric?.key === key),
				`metric ${key} missing: ${got}`,
			);
		}
		for (const value of c.dims || []) {
			assert.ok(
				live.some((x) => x.dimension?.value === value),
				`dim ${value} missing: ${got}`,
			);
		}
		if (c.places) {
			const paths = live
				.filter((x) => x.kind === 'place')
				.map((x) => x.geo.path)
				.sort();
			assert.deepEqual(paths, [...c.places].sort(), got);
		}
	});
}
