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
	{
		round: 4,
		q: 'houses under half a million in phoenix',
		filter: { propertyTypes: ['single_family'], maxPrice: 500000 },
	},
	{ round: 4, q: '300-400k homes in boise', filter: { minPrice: 300000, maxPrice: 400000 } },
	{ round: 4, q: 'max 500k in sacramento', filter: { maxPrice: 500000 } },
	{ round: 4, q: 'homes below 200 thousand in memphis', filter: { maxPrice: 200000 } },
	{ round: 4, q: 'at least 800k homes in seattle', filter: { minPrice: 800000 } },
	{
		round: 4,
		q: 'homes from $400k to $600k in raleigh',
		filter: { minPrice: 400000, maxPrice: 600000 },
	},
	{
		round: 4,
		q: 'houses less than 350,000 in tampa',
		filter: { propertyTypes: ['single_family'], maxPrice: 350000 },
	},
	{ round: 4, q: '3 bed under 400k in orlando', filter: { minBed: 3, maxPrice: 400000 } },
	{ round: 4, q: 'homes up to $2 million in san jose', filter: { maxPrice: 2000000 } },
	{ round: 4, q: 'homes under 300 grand in akron', filter: { maxPrice: 300000 } },
	{ round: 4, q: 'homes under 1.5 mil in austin', filter: { maxPrice: 1500000 } },
	{
		round: 4,
		q: 'condos $450k-$550k in denver',
		filter: { minPrice: 450000, maxPrice: 550000, propertyTypes: ['condo'] },
	},
	{ round: 4, q: 'sub 400k homes in tucson', filter: { maxPrice: 400000 } },
	{ round: 4, q: 'homes under a million in irvine', filter: { maxPrice: 1000000 } },
	{ round: 4, q: 'no more than 600k in fresno', filter: { maxPrice: 600000 } },
	{ round: 4, q: 'homes 400k max in mesa', filter: { maxPrice: 400000 } },
	{
		round: 4,
		q: 'townhomes in the 300s in plano',
		filter: { minPrice: 300000, maxPrice: 399999, propertyTypes: ['townhouse'] },
	},
	{ round: 4, q: 'homes under 250 thousand dollars in toledo', filter: { maxPrice: 250000 } },
	{ round: 4, q: 'homes priced below 2m in boston', filter: { maxPrice: 2000000 } },
	// Round 5: down payment / equity (PRICE_CUES, default 20% down).
	{ round: 5, q: 'homes with 80k down in austin', filter: { maxPrice: 400000 } },
	{ round: 5, q: '50k down payment homes in denver', filter: { maxPrice: 250000 } },
	{
		round: 5,
		q: 'houses with $60,000 down in phoenix',
		filter: { propertyTypes: ['single_family'], maxPrice: 300000 },
	},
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
	{
		round: 5,
		q: 'condo 30k down in miami',
		filter: { propertyTypes: ['condo'], maxPrice: 150000 },
	},
	// r6: monthly payment (x PRICE_CUES.monthlyToPrice = 160) / pre-approval / budget
	{ round: 6, q: 'homes with 2500 a month payment in austin', filter: { maxPrice: 400000 } },
	{ round: 6, q: 'mortgage under 2k/month in denver', filter: { maxPrice: 320000 } },
	{ round: 6, q: '3000 monthly payment in phoenix', filter: { maxPrice: 480000 } },
	{
		round: 6,
		q: 'houses i can afford at 1800 per month in tulsa',
		filter: { propertyTypes: ['single_family'], maxPrice: 288000 },
	},
	{ round: 6, q: '$2,500/mo mortgage in akron', filter: { maxPrice: 400000 } },
	{
		round: 6,
		q: '3 bed with mortgage under 2200 a month in memphis',
		filter: { minBed: 3, maxPrice: 352000 },
	},
	{ round: 6, q: 'pre-approved for 450k in boise', filter: { maxPrice: 450000 } },
	{
		round: 6,
		q: 'preapproved 300k condo in miami',
		filter: { propertyTypes: ['condo'], maxPrice: 300000 },
	},
	{ round: 6, q: 'pre approval of 525k in raleigh', filter: { maxPrice: 525000 } },
	{ round: 6, q: 'budget 600k in seattle', filter: { maxPrice: 600000 } },
	{ round: 6, q: 'max budget of $350,000 in tampa', filter: { maxPrice: 350000 } },
	{
		round: 6,
		q: 'my budget is 400 to 500k in orlando',
		filter: { minPrice: 400000, maxPrice: 500000 },
	},
	// Round 7: income and loan types (income x PRICE_CUES.incomeToPrice; loan / (1 - down%))
	{ round: 7, q: 'i make 120k a year what can i afford in dallas', filter: { maxPrice: 480000 } },
	{ round: 7, q: 'salary 90k how much can i afford in columbus', filter: { maxPrice: 360000 } },
	{ round: 7, q: 'household income of 150k afford in denver', filter: { maxPrice: 600000 } },
	{ round: 7, q: '$400k mortgage in phoenix', filter: { maxPrice: 500000 } },
	{ round: 7, q: 'loan amount 320k in tulsa', filter: { maxPrice: 400000 } },
	{ round: 7, q: 'fha approved condos in miami', filter: { propertyTypes: ['condo'] } },
	{ round: 7, q: 'va loan houses in tampa', filter: { propertyTypes: ['single_family'] } },
	{ round: 7, q: 'cash only properties in detroit', dims: ['distressed'] },
	{
		round: 7,
		q: 'first time buyer condos under 250k in ohio',
		dims: ['budget'],
		filter: { propertyTypes: ['condo'], maxPrice: 250000 },
	},
	// Round 8: fees and taxes
	{ round: 8, q: 'condos with no hoa in tampa', filter: { propertyTypes: ['condo'], maxHoa: 0 } },
	{ round: 8, q: 'hoa under 200 in phoenix', filter: { maxHoa: 200 } },
	{ round: 8, q: 'hoa fees less than $150 a month in denver', filter: { maxHoa: 150 } },
	{ round: 8, q: 'no hoa fees and under 400k in boise', filter: { maxHoa: 0, maxPrice: 400000 } },
	{
		round: 8,
		q: 'houses with hoa under 100 and 3 beds in plano',
		filter: { propertyTypes: ['single_family'], maxHoa: 100, minBed: 3 },
	},
	{ round: 8, q: 'no hoa or mello roos in irvine', filter: { maxHoa: 0 } },
	{ round: 8, q: 'low hoa townhomes in charlotte', filter: { propertyTypes: ['townhouse'] } },
	{
		round: 8,
		q: 'monthly dues under 300 condo in chicago',
		filter: { propertyTypes: ['condo'], maxHoa: 300 },
	},
	// Round 9: rent money talk
	{
		round: 9,
		q: 'apartments for rent under 1800 in austin',
		filter: { searchPropertyStatus: 'FOR_RENT', propertyTypes: ['condo'], maxPrice: 1800 },
	},
	{
		round: 9,
		q: 'rent max 2k a month in denver',
		filter: { searchPropertyStatus: 'FOR_RENT', maxPrice: 2000 },
	},
	{
		round: 9,
		q: 'rentals between 1500 and 2200 in phoenix',
		filter: { searchPropertyStatus: 'FOR_RENT', minPrice: 1500, maxPrice: 2200 },
	},
	{
		round: 9,
		q: '2 bed for rent 2500/mo in seattle',
		filter: { searchPropertyStatus: 'FOR_RENT', minBed: 2, maxPrice: 2500 },
	},
	{
		round: 9,
		q: 'houses for rent under $3,000 a month in atlanta',
		filter: { searchPropertyStatus: 'FOR_RENT', propertyTypes: ['single_family'], maxPrice: 3000 },
	},
	{
		round: 9,
		q: 'room for rent under 900 in boston',
		filter: { searchPropertyStatus: 'FOR_RENT', maxPrice: 900 },
	},
	{
		round: 9,
		q: 'cheap rentals in memphis',
		dims: ['budget'],
		filter: { searchPropertyStatus: 'FOR_RENT' },
	},
	{ round: 9, q: 'section 8 rentals in cleveland', dims: ['subsidized'] },
	{
		round: 9,
		q: 'utilities included apartments in chicago',
		filter: { searchPropertyStatus: 'FOR_RENT', propertyTypes: ['condo'] },
	},
	// Round 10: size and lot (lot in sqft, 1 acre = 43560)
	{ round: 10, q: 'at least 2,500 square feet in frisco', filter: { minSqft: 2500 } },
	{
		round: 10,
		q: 'under 1200 sq ft condo in miami',
		filter: { propertyTypes: ['condo'], maxSqft: 1200 },
	},
	{ round: 10, q: '1500 to 2000 sq ft in raleigh', filter: { minSqft: 1500, maxSqft: 2000 } },
	{ round: 10, q: 'half acre lot in boise', filter: { propertyTypes: ['land'], minLot: 21780 } },
	{
		round: 10,
		q: 'houses on 1 acre or more in austin',
		filter: { propertyTypes: ['single_family'], minLot: 43560 },
	},
	{
		round: 10,
		q: 'houses with 5+ acres in ocala',
		filter: { propertyTypes: ['single_family'], minLot: 217800 },
	},
	{
		round: 10,
		q: 'big backyard houses in dallas',
		dims: ['yard'],
		filter: { propertyTypes: ['single_family'] },
	},
	{ round: 10, q: '3000+ sqft homes in katy', filter: { minSqft: 3000 } },
	{ round: 10, q: 'quarter acre lot in mesa', filter: { propertyTypes: ['land'], minLot: 10890 } },
	// Round 11: age and features
	{ round: 11, q: 'built in 2015 or newer in frisco', filter: { minYear: 2015 } },
	{
		round: 11,
		q: 'new construction townhomes in charlotte',
		filter: { propertyTypes: ['townhouse'], isNewConstruction: true },
	},
	{
		round: 11,
		q: 'houses with a pool in phoenix',
		dims: ['pool'],
		filter: { propertyTypes: ['single_family'] },
	},
	{
		round: 11,
		q: '2 car garage houses in mesa',
		dims: ['garage'],
		filter: { propertyTypes: ['single_family'] },
	},
	{
		round: 11,
		q: 'single story houses in las vegas',
		dims: ['singleStory'],
		filter: { propertyTypes: ['single_family'] },
	},
	{
		round: 11,
		q: 'waterfront condos in tampa',
		dims: ['waterfront'],
		filter: { propertyTypes: ['condo'] },
	},
	{ round: 11, q: 'houses with finished basement in denver', dims: ['basement'] },
	{ round: 11, q: 'open houses this weekend in austin', filter: { isOpenHousesOnly: true } },
	{ round: 11, q: 'gated community in naples', dims: ['gated'] },
	{
		round: 11,
		q: 'golf course condos in scottsdale',
		dims: ['golf'],
		filter: { propertyTypes: ['condo'] },
	},
	{
		round: 11,
		q: 'ranch homes built before 1980 in tulsa',
		filter: { propertyTypes: ['single_family'], maxYear: 1980 },
	},
	// Round 12: metric synonyms I
	{ round: 12, q: 'median home price in boise', metrics: ['homeValue'] },
	{ round: 12, q: 'how much are houses in nashville', metrics: ['homeValue'] },
	{ round: 12, q: 'median household income in austin', metrics: ['income'] },
	{ round: 12, q: 'jobless rate in detroit', metrics: ['unemployment'] },
	{ round: 12, q: 'average rent in denver', metrics: ['rent'] },
	{ round: 12, q: 'population of plano', metrics: ['population'] },
	{ round: 12, q: 'fastest growing cities in texas', metrics: ['growth'] },
	{ round: 12, q: 'median age in sarasota', metrics: ['age'] },
	{ round: 12, q: 'poverty rate in memphis', metrics: ['poverty'] },
	{ round: 12, q: 'percent with college degree in boulder', metrics: ['education'] },
	{ round: 12, q: 'homeownership rate in miami', metrics: ['ownership'] },
	// Round 13: metric synonyms II
	{ round: 13, q: 'job market in raleigh', metrics: ['unemployment'] },
	{ round: 13, q: 'cities with lots of retirees in arizona', metrics: ['age'] },
	{ round: 13, q: 'young professionals neighborhoods in chicago', metrics: ['age'] },
	{ round: 13, q: 'most educated towns in massachusetts', metrics: ['education'] },
	{ round: 13, q: 'renters vs owners in boston', metrics: ['ownership'] },
	{ round: 13, q: 'wealthy suburbs of atlanta', metrics: ['income'] },
	{ round: 13, q: 'booming towns in idaho', metrics: ['growth'] },
	{ round: 13, q: 'top rated schools in plano', metrics: ['schools'] },
	{ round: 13, q: 'how many people live in austin', metrics: ['population'] },
	{ round: 13, q: 'cost of rent in seattle', metrics: ['rent'] },
	// Round 14: intent and lifestyle
	{ round: 14, q: 'starter homes in columbus', dims: ['budget'] },
	{ round: 14, q: 'fixer upper houses in baltimore', dims: ['fixer'] },
	{ round: 14, q: 'investment property in memphis', dims: ['invest'] },
	{ round: 14, q: 'cash flow rentals in cleveland', dims: ['invest'] },
	{ round: 14, q: 'best places to retire in florida', dims: ['senior'] },
	{ round: 14, q: 'pet friendly apartments in denver', dims: ['pet'] },
	{ round: 14, q: 'luxury homes in scottsdale', dims: ['luxury'] },
	{ round: 14, q: 'quiet suburbs near dallas', dims: ['quiet'] },
	{ round: 14, q: 'walkable downtown condos in portland', dims: ['center'] },
	{ round: 14, q: 'house with in law suite in san diego', dims: ['multiGen'] },
	{ round: 14, q: 'low maintenance homes in sun city', dims: ['lowMaintenance'] },
	{ round: 14, q: 'airbnb friendly condos in gatlinburg', dims: ['shortTerm'] },
	{ round: 14, q: 'rent to own homes in houston', dims: ['rentToOwn'] },
	// Round 15: SEO long-tail
	{
		round: 15,
		q: 'homes for sale in austin tx under 400k',
		filter: { maxPrice: 400000 },
		places: ['tx/austin'],
	},
	{
		round: 15,
		q: 'condos for sale in miami beach under 500k',
		filter: { propertyTypes: ['condo'], maxPrice: 500000 },
	},
	{
		round: 15,
		q: '3 bedroom houses for sale in tulsa ok',
		filter: { propertyTypes: ['single_family'], minBed: 3 },
		places: ['ok/tulsa'],
	},
	{
		round: 15,
		q: 'best neighborhoods in denver for families',
		dims: ['family'],
		places: ['co/denver'],
	},
	{
		round: 15,
		q: 'cheap houses for sale in ohio under 100k',
		filter: { propertyTypes: ['single_family'], maxPrice: 100000 },
	},
	{
		round: 15,
		q: 'townhomes for rent in charlotte nc',
		filter: { propertyTypes: ['townhouse'], searchPropertyStatus: 'FOR_RENT' },
	},
	{ round: 15, q: 'land for sale in texas hill country', filter: { propertyTypes: ['land'] } },
	{
		round: 15,
		q: 'mobile homes for sale in ocala fl',
		filter: { propertyTypes: ['mobile'] },
		places: ['fl/ocala'],
	},
	{
		round: 15,
		q: 'new construction homes in frisco tx',
		filter: { isNewConstruction: true },
		places: ['tx/frisco'],
	},
	// Round 16: SEO question form
	{ round: 16, q: 'is boise a good place to live', places: ['id/boise'] },
	{ round: 16, q: 'how much is a house in nashville', metrics: ['homeValue'] },
	{ round: 16, q: 'what is the average rent in phoenix', metrics: ['rent'] },
	{ round: 16, q: 'austin vs dallas', places: ['tx/austin', 'tx/dallas'] },
	{ round: 16, q: 'how much house can i afford with 100k salary', filter: { maxPrice: 400000 } },
	{ round: 16, q: 'where can i buy a house for under 200k', filter: { maxPrice: 200000 } },
	{ round: 16, q: 'what are the best schools in plano', metrics: ['schools'] },
	{ round: 16, q: 'is it cheaper to rent or buy in seattle', places: ['wa/seattle'] },
	// Round 17: typos and slang
	{ round: 17, q: 'condoo in miami', filter: { propertyTypes: ['condo'] } },
	{ round: 17, q: 'townhose in denver', filter: { propertyTypes: ['townhouse'] } },
	{ round: 17, q: '3 bedrom in tampa', filter: { minBed: 3 } },
	{ round: 17, q: '3bd 2ba in austin', filter: { minBed: 3, minBath: 2 } },
	{
		round: 17,
		q: '2br2ba condo in miami',
		filter: { propertyTypes: ['condo'], minBed: 2, minBath: 2 },
	},
	{
		round: 17,
		q: 'sfh under 300k in tulsa',
		filter: { propertyTypes: ['single_family'], maxPrice: 300000 },
	},
	{
		round: 17,
		q: 'appartments for rent in boston',
		filter: { propertyTypes: ['condo'], searchPropertyStatus: 'FOR_RENT' },
	},
	{
		round: 17,
		q: 'houses w/ pool in phoenix',
		dims: ['pool'],
		filter: { propertyTypes: ['single_family'] },
	},
	{ round: 17, q: '4bed 3bath in plano', filter: { minBed: 4, minBath: 3 } },
	// Round 18: negatives and noise
	{ round: 18, q: 'price is not an issue condos in miami', filter: { propertyTypes: ['condo'] } },
	{
		round: 18,
		q: 'i just sold my house looking for condos in tampa',
		filter: { propertyTypes: ['condo'] },
	},
	{ round: 18, q: 'my kid is 3 and we need 4 bedrooms in plano', filter: { minBed: 4 } },
	{ round: 18, q: 'mortgage payment calculator', filter: {} },
	{ round: 18, q: 'open to anything in denver', filter: {}, places: ['co/denver'] },
	{ round: 18, q: 'we have 2 dogs need a yard in austin', dims: ['yard'] },
	{ round: 18, q: 'moving for work in 2 months to raleigh', filter: {} },
	// Round 19: mixed long sentences
	{
		round: 19,
		q: 'looking for a 3 bed 2 bath house with a pool under 450k in phoenix',
		dims: ['pool'],
		filter: { propertyTypes: ['single_family'], minBed: 3, minBath: 2, maxPrice: 450000 },
	},
	{
		round: 19,
		q: 'we have 80k down and want a townhome with no hoa in charlotte',
		filter: { propertyTypes: ['townhouse'], maxPrice: 400000, maxHoa: 0 },
	},
	{
		round: 19,
		q: 'pet friendly 2 bedroom apartment for rent under 2000 in denver',
		dims: ['pet'],
		filter: {
			searchPropertyStatus: 'FOR_RENT',
			propertyTypes: ['condo'],
			minBed: 2,
			maxPrice: 2000,
		},
	},
	{
		round: 19,
		q: 'single story houses built after 2010 over 2000 sqft in mesa',
		dims: ['singleStory'],
		filter: { propertyTypes: ['single_family'], minYear: 2010, minSqft: 2001 },
	},
	{
		round: 19,
		q: 'preapproved for 500k need 4 beds near good schools in plano',
		metrics: ['schools'],
		filter: { maxPrice: 500000, minBed: 4 },
	},
	{
		round: 19,
		q: 'new construction condos with 2 baths under 600k in austin',
		filter: { propertyTypes: ['condo'], isNewConstruction: true, minBath: 2, maxPrice: 600000 },
	},
	{
		round: 19,
		q: 'half acre lot houses with garage between 300k and 400k in boise',
		dims: ['garage'],
		filter: { propertyTypes: ['single_family'], minLot: 21780, minPrice: 300000, maxPrice: 400000 },
	},
	// Round 20: the query streams; the last place decision wins
	{
		round: 20,
		q: "san jose ca house for sale 2bed 2bath let's change to san mateo back to san jose",
		places: ['ca/san-jose'],
	},
	{ round: 20, q: "austin let's change to dallas", places: ['tx/dallas'] },
	{ round: 20, q: 'homes in austin, change to dallas, no back to austin', places: ['tx/austin'] },
	{ round: 20, q: 'denver go to boulder then back to denver', places: ['co/denver'] },
	{ round: 20, q: 'condo in miami, switch to tampa', places: ['fl/tampa'] },
	// Round 21: exclude vs top priority per place (stance)
	{
		round: 21,
		q: 'homes in san jose not san mateo',
		places: ['ca/san-jose'],
		stances: { 'ca/san-mateo': 'exclude' },
	},
	{
		round: 21,
		q: 'san jose instead of san mateo',
		places: ['ca/san-jose'],
		stances: { 'ca/san-jose': 'prefer', 'ca/san-mateo': 'exclude' },
	},
	{
		round: 21,
		q: 'san mateo rather than san jose',
		places: ['ca/san-mateo'],
		stances: { 'ca/san-mateo': 'prefer', 'ca/san-jose': 'exclude' },
	},
	{
		round: 21,
		q: 'san mateo is my top choice, san jose second',
		places: ['ca/san-mateo'],
		filter: {},
		stances: { 'ca/san-mateo': 'prefer' },
	},
	{
		round: 21,
		q: 'san jose, definitely not san mateo, back to san mateo',
		places: ['ca/san-mateo'],
		stances: { 'ca/san-mateo': 'prefer' },
	},
	{
		round: 21,
		q: 'austin, not dallas, never dallas',
		places: ['tx/austin'],
		stances: { 'tx/dallas': 'exclude' },
	},
	{ round: 21, q: 'texas except houston', places: ['tx'], stances: { 'tx/houston': 'exclude' } },
	// Round 22: a decision picks the next place; places only compared stay context
	{
		round: 22,
		q: 'I decided to buy a house in Austin after comparing San Francisco prices',
		places: ['tx/austin'],
		stances: { 'tx/austin': 'prefer' },
	},
	{
		round: 22,
		q: 'I decided to buy a house in Austin after looking at the house prices in San Francisco',
		places: ['tx/austin'],
	},
	{
		round: 22,
		q: 'After comparing house prices in San Francisco, I decided to buy a house in Austin',
		places: ['tx/austin'],
	},
	{ round: 22, q: 'decided not to buy in dallas, austin instead', places: ['tx/austin'] },
	// "no, change to X" switches (a state too); "no change to X" keeps the first place
	{ round: 23, q: 'should me some house in austin. no, change to new york', places: ['ny'] },
	{ round: 23, q: 'should me some house in austin,no change to new york', places: ['tx/austin'] },
	{ round: 23, q: 'homes in austin. actually, new york', places: ['ny'] },
	{ round: 23, q: 'homes in austin. no wait, new york', places: ['ny'] },
	{ round: 23, q: 'homes in austin. let s do new york', places: ['ny'] },
	{ round: 23, q: 'homes in austin. how about new york', places: ['ny'] },
	{ round: 23, q: 'homes in austin. what about florida', places: ['fl'] },
	{ round: 23, q: 'homes in austin. never mind, new york', places: ['ny'] },
	{ round: 23, q: 'homes in austin, never switch to florida', places: ['tx/austin'] },
	{ round: 23, q: 'i like austin, what about the price', places: ['tx/austin'] },
	{ round: 23, q: 'homes in austin. no, switch to dallas', places: ['tx/dallas'] },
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
		const all = extractQuery(c.q, null, index).chips;
		const live = all.filter((x) => !x.supersededBy);
		const got = live
			.map((x) => `${x.kind}:${x.metric?.key || x.dimension?.value || x.geo?.path}`)
			.join(' | ');
		if (c.filter) {
			// sort rides on some intents; test/geoCanvas.sort.test.js covers it
			const { sortColumn, sortOrder, ...filter } = Object.assign(
				{},
				...live.map((x) => x.dimension?.filter || {}),
			);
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
		for (const [path, stance] of Object.entries(c.stances || {})) {
			const chip = all.find((x) => x.geo?.path === path);
			assert.equal(chip?.stance, stance, `${path} stance: ${got}`);
		}
	});
}
