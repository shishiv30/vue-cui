// 50 school-search inputs as regular users type them (geo canvas /geo).
// places: geo paths extractQuery must find. school: parseSchoolQuery result.
// Every case must recommend schools in the place; each links to a home search by SOA school id
// (public: boundary; charter/private: 5 mi around the school). No SOA id yet: the city.
// No CCD state reports magnet schools, so "magnet" is not a filter.
const E = ['elementary'];
const M = ['middle'];
const H = ['high'];
const P = ['preschool'];
export default [
	{
		q: 'I want to rent a house closer to Round rock with preschool support',
		places: ['tx/round-rock'],
		school: { level: P, grades: [-1] },
		nearest: true,
	},
	{
		q: 'I have kid 6years old I want to buy a house closer to round rock tx school is very important for me to pick a property',
		places: ['tx/round-rock'],
		school: { level: E, minRating: 8 },
	},
	{
		q: 'my son is 6 years old, looking for a home near good elementary schools in Austin TX',
		places: ['tx/austin'],
		school: { level: E, minRating: 8 },
	},
	{
		q: 'we have a 14 year old daughter, need a house in Plano TX with a top rated high school',
		places: ['tx/plano'],
		school: { level: H, minRating: 8 },
	},
	{
		q: 'family with two kids 8 and 12, want good schools in Frisco TX',
		places: ['tx/frisco'],
		school: { level: [...E, ...M], minRating: 8 },
	},
	{ q: 'best middle schools in Katy TX', places: ['tx/katy'], school: { level: M, minRating: 8 } },
	{
		q: 'homes near high rated elementary school Cedar Park TX',
		places: ['tx/cedar-park'],
		school: { level: E, minRating: 8 },
	},
	{
		q: 'kindergarten next year, which neighborhoods in Irvine CA have the best schools',
		places: ['ca/irvine'],
		school: { level: E, minRating: 8, grades: [0] },
	},
	{
		q: 'my kids are 5 and 9, moving to San Jose CA, school district matters a lot',
		places: ['ca/san-jose'],
		school: { level: E, minRating: 8 },
	},
	{
		q: 'looking for a house in Sugar Land TX close to a good high school for my teenager',
		places: ['tx/sugar-land'],
		school: { level: H, minRating: 8 },
	},
	{
		q: 'toddler at home, want a preschool nearby in Seattle WA',
		places: ['wa/seattle'],
		school: { level: P, grades: [-1] },
	},
	{
		q: 'private high school near Houston TX',
		places: ['tx/houston'],
		school: { level: H, mode: ['private'] },
	},
	{ q: 'charter schools in Phoenix AZ', places: ['az/phoenix'], school: { mode: ['charter'] } },
	{
		q: 'elementary school rated 9+ in Naperville IL',
		places: ['il/naperville'],
		school: { level: E, minRating: 9 },
	},
	{
		q: 'I want my 7 year old in a great public school, Boise ID',
		places: ['id/boise'],
		school: { level: E, mode: ['public'], minRating: 8 },
	},
	{
		q: 'need a 3 bed house in Round Rock TX under 500k, schools are a priority',
		places: ['tx/round-rock'],
		school: { minRating: 8 },
	},
	{
		q: 'our daughter starts 6th grade in the fall, good middle school in Georgetown TX please',
		places: ['tx/georgetown'],
		school: { level: M, minRating: 8, grades: [6] },
	},
	{ q: 'top rated schools Pflugerville TX', places: ['tx/pflugerville'], school: { minRating: 8 } },
	{
		q: 'kids 10 and 15 years old, Denver CO, education is important',
		places: ['co/denver'],
		school: { level: [...E, ...H], minRating: 8 },
	},
	{
		q: 'house near the best high school in Leander TX',
		places: ['tx/leander'],
		school: { level: H, minRating: 8 },
	},
	{ q: 'catholic school near Chicago IL', places: ['il/chicago'], school: { mode: ['private'] } },
	{ q: 'magnet school options in Dallas TX', places: ['tx/dallas'], school: {} },
	{
		q: 'family of four relocating to Raleigh NC, we care about schools',
		places: ['nc/raleigh'],
		school: { minRating: 8 },
	},
	{
		q: 'homes for sale in Cary NC with excellent elementary schools',
		places: ['nc/cary'],
		school: { level: E, minRating: 8 },
	},
	{
		q: 'my 4 year old needs pre-k, looking in Atlanta GA',
		places: ['ga/atlanta'],
		school: { level: P, grades: [-1] },
	},
	{
		q: 'high school freshman next year, moving to Scottsdale AZ',
		places: ['az/scottsdale'],
		school: { level: H },
	},
	{
		q: 'good school district in Bellevue WA under 1.5m',
		places: ['wa/bellevue'],
		school: { minRating: 8 },
	},
	{
		q: 'twins age 11, middle school matters, Overland Park KS',
		places: ['ks/overland-park'],
		school: { level: M, minRating: 8 },
	},
	{ q: 'house close to elementary school in Allen TX', places: ['tx/allen'], school: { level: E } },
	{
		q: 'best schools in Carmel IN for a family with young kids',
		places: ['in/carmel'],
		school: { minRating: 8 },
	},
	{
		q: 'I have a 16yo, need a strong high school in Fairfax VA',
		places: ['va/fairfax_county'],
		school: { level: H, minRating: 8 },
	},
	{
		q: 'school rating at least 7 in Tampa FL, 2 kids',
		places: ['fl/tampa'],
		school: { minRating: 7 },
	},
	{
		q: 'my son is in 3rd grade, buying a condo in Miami FL',
		places: ['fl/miami'],
		school: { level: E, grades: [3] },
	},
	{
		q: 'kids ages 6 and 13, want highly rated schools in Columbus OH',
		places: ['oh/columbus'],
		school: { level: [...E, ...M], minRating: 8 },
	},
	{
		q: 'public high school near Portland OR, my teen plays soccer',
		places: ['or/portland'],
		school: { level: H, mode: ['public'] },
	},
	{
		q: 'starter home in Nashville TN, baby on the way, good schools later',
		places: ['tn/nashville'],
		school: { level: P, minRating: 8, grades: [-1] },
	},
	{ q: 'montessori school near Boulder CO', places: ['co/boulder'], school: { mode: ['private'] } },
	{
		q: 'top middle school in Cupertino CA',
		places: ['ca/cupertino'],
		school: { level: M, minRating: 8 },
	},
	{ q: 'homes near great schools in Lakeway TX', places: ['tx/lakeway'], school: { minRating: 8 } },
	{
		q: 'need elementary and middle school close by, Mckinney TX',
		places: ['tx/mckinney'],
		school: { level: [...E, ...M] },
	},
	{
		q: 'we have 3 kids 5, 8 and 14 years old, moving to Charlotte NC, schools must be good',
		places: ['nc/charlotte'],
		school: { level: [...E, ...H], minRating: 8 },
	},
	{
		q: 'is there a good high school in Round Rock TX',
		places: ['tx/round-rock'],
		school: { level: H, minRating: 8 },
	},
	{
		q: 'kindergarten in Austin TX rated 8+',
		places: ['tx/austin'],
		school: { level: E, minRating: 8, grades: [0] },
	},
	{
		q: 'my daughter is 12, Minneapolis MN, want a top ranked middle school',
		places: ['mn/minneapolis'],
		school: { level: M, minRating: 8 },
	},
	{
		q: 'house in San Antonio TX near a charter high school',
		places: ['tx/san-antonio'],
		school: { level: H, mode: ['charter'] },
	},
	{
		q: 'quality education for my children in Ann Arbor MI',
		places: ['mi/ann-arbor'],
		school: { minRating: 8 },
	},
	{
		q: 'looking at Folsom CA because of the schools, son is 9',
		places: ['ca/folsom'],
		school: { level: E },
	},
	{
		q: 'teenager going into 10th grade, need a home in Salt Lake City UT',
		places: ['ut/salt-lake-city'],
		school: { level: H, grades: [10] },
	},
	{
		q: 'best elementary in Brentwood TN',
		places: ['tn/brentwood'],
		school: { level: E, minRating: 8 },
	},
	{
		q: 'kids 7 yo and 2 yo, want daycare and a good elementary in Plano TX',
		places: ['tx/plano'],
		school: { level: [...P, ...E], minRating: 8, grades: [-1] },
	},
	{ q: 'schools near 78664', places: ['tx/78664'], school: {} },
];
