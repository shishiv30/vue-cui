/**
 * Market section text for geo search and detail pages. `helpers/market.ts` fills the
 * placeholders: {name}, {month}, {listPrice}, {pricePerSqft}, {dom}, {inventory}, {change}.
 * tiles: order and labels of the summary tiles.
 * priceSteps: "Under $X" links, as multiples of the median list price.
 */
export default {
	title: '{name} real estate market',
	tiles: [
		{ key: 'listPrice', label: 'Median list price' },
		{ key: 'pricePerSqft', label: 'Median price / sqft' },
		{ key: 'inventory', label: 'Homes for sale' },
		{ key: 'dom', label: 'Median days on market' },
	],
	priceSteps: [0.75, 1, 1.5],
	priceLink: 'Under {price}',
	faq: [
		{
			q: 'How much does a home cost in {name}?',
			a: 'The median list price in {name} is {listPrice} as of {month}, {change} over the last 6 months.',
		},
		{
			q: 'How fast do homes sell in {name}?',
			a: 'Homes in {name} stay on the market for a median of {dom} days.',
		},
		{
			q: 'How many homes are for sale in {name}?',
			a: 'There are {inventory} homes for sale in {name}.',
		},
		{
			q: 'What is the price per square foot in {name}?',
			a: 'The median price per square foot in {name} is {pricePerSqft}.',
		},
	],
};
