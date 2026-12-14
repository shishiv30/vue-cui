/** Noisy sentences with a few real geo keywords, and the one place each one means (test/geoCanvas.sentences.test.js). */
export default [
	[
		'This morning I was so happy, mom said we are going to buy a new house closer to the tx oh by the way Imean austin the center of teaxs',
		'tx/austin',
	],
	[
		'my sister just moved to seatle and keeps saying the coffee in washington is better',
		'wa/seattle',
	],
	[
		'we drove all night with the windows down and finally reached miami florida at sunrise',
		'fl/miami',
	],
	[
		'thinking about retiring somewhere warm, maybe phoenix az, my knees really hate the cold',
		'az/phoenix',
	],
	['honestly the pizza in chicago il beats anything i had on vacation last year', 'il/chicago'],
	['my boss wants us to open a small office near denver colorado next spring', 'co/denver'],
	[
		'grandpa grew up in boston massachusetts and still talks about the harbor every dinner',
		'ma/boston',
	],
	['is it crazy expensive to rent a condo in san francisco ca these days', 'ca/san-francisco'],
	['after the wedding we might settle down somewhere quiet in nashvile tennessee', 'tn/nashville'],
	['the kids loved the zoo, but portland oregon was rainy the whole week', 'or/portland'],
	[
		'she keeps telling everyone atlanta ga has the best food, i still prefer my hometown',
		'ga/atlanta',
	],
	['looking for a quiet place with good schools around raleigh nc for the twins', 'nc/raleigh'],
	['we are flying into las vegas nevada for a conference, not gambling i promise', 'nv/las-vegas'],
	['my cousin finally bought a townhouse near dallas texas for under 400k', 'tx/dallas'],
	['can you imagine waking up by the beach in san diego california forever', 'ca/san-diego'],
	['my brother complains about the traffic in houston tx every single day', 'tx/houston'],
	['we visited new york city last summer and walked until our feet hurt', 'ny/new-york'],
	['dad found a cheap old farmhouse just outside columbus ohio with a big barn', 'oh/columbus'],
	['i think minneapolis mn is freezing but the people there are so nice', 'mn/minneapolis'],
	[
		'planning a long road trip and the main stop is salt lake city utah, then home',
		'ut/salt-lake-city',
	],
	// A state code alone that is also a city alias means the city; after a city it is the state.
	['I want to buy house in LA', 'ca/los-angeles'],
	['I want to buy house in New Orleans LA', 'la/new-orleans'],
	['homes in NY', 'ny/new-york'],
	['condo in Buffalo NY', 'ny/buffalo'],
];
