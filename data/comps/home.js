/**
 * Home `/` static content (DS-11). Read by `server/controllers/home.ts` (popular cities) and
 * `client/src/pages/Home.vue` (hero, blocks, guides). No brand names.
 */
export default {
	hero: {
		title: 'Find your next home',
		text: 'Homes for sale, market numbers, schools and places nearby, by city, ZIP code and neighborhood.',
		placeholder: 'Search by city',
	},
	blocks: [
		{
			icon: 'icon-home',
			title: 'Every home for sale',
			text: 'Browse listings with photos, facts and price history, and filter by price, beds and baths.',
		},
		{
			icon: 'icon-line-chart',
			title: 'Know the market',
			text: 'Median prices, price per square foot and days on market for every city and ZIP code.',
		},
		{
			icon: 'icon-map-marker',
			title: 'See the neighborhood',
			text: 'Assigned schools, restaurants, groceries and parks near each home.',
		},
	],
	guides: {
		title: 'Start here',
		items: [
			{
				title: 'Homes near you',
				text: 'Search around your current city.',
				href: '/property/search',
			},
			{
				title: 'Browse by state',
				text: 'Every state, county, city and ZIP code.',
				href: '/property/sitemap',
			},
			{
				title: 'Austin market',
				text: 'Prices, schools and nearby cities in one place.',
				href: '/property/tx/austin',
			},
		],
	},
	popular: {
		title: 'Popular cities',
		links: [
			{ text: 'Austin, TX', href: '/property/tx/austin' },
			{ text: 'Dallas, TX', href: '/property/tx/dallas' },
			{ text: 'Houston, TX', href: '/property/tx/houston' },
			{ text: 'Phoenix, AZ', href: '/property/az/phoenix' },
			{ text: 'Denver, CO', href: '/property/co/denver' },
			{ text: 'Seattle, WA', href: '/property/wa/seattle' },
			{ text: 'Atlanta, GA', href: '/property/ga/atlanta' },
			{ text: 'Charlotte, NC', href: '/property/nc/charlotte' },
		],
	},
};
