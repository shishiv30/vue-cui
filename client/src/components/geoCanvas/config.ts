/**
 * Geo canvas look and motion: one place to tune the scene.
 * Colors stay CSS tokens (`--gc-*` in client/src/pages/GeoCanvas.scss); everything numeric lives here.
 */
export const SCENE_CONFIG = {
	/** Global animation speed: 1 = the MOTION timings, 0.5 = half speed, 2 = twice as fast. */
	speed: 1,
	/** A query's animation (parse + results) fits in this many ms; ambient motion is not scaled. */
	queryBudgetMs: 2000,
	/** Timings (ms) at speed 1. */
	motion: {
		charIn: 240, // a typed char fades and settles
		converge: 700, // particles gather into a new node
		pop: 600, // node pops in
		exit: 600, // node / link fades and shrinks out
		linkIn: 1100, // a link grows out of its source
		hop: 1500, // next link of a chain starts this long after the previous one
		travel: 3200, // a light dot crossing one link (first pass)
		glow: 1600, // halo swells and settles after the light arrives
		cometPeriod: 8000, // idle: one comet per link per period
		cometTravel: 5000, // idle: part of the period the comet moves
		chipStep: 420, // bench chips leave the raw line one by one
		bubble: 4500, // saved-token bubble rise
		strike: 900, // a replaced chip is struck through
		glide: 600, // node position glide time constant
	},
	/** Node radius (px) by geo type or node kind. */
	radius: {
		state: 8,
		county: 6.5,
		city: 6,
		neighborhood: 5,
		zip: 5,
		word: 3.5,
		link: 3.5,
		place: 4.5,
		metric: 4.5,
		dimension: 4.5,
	} as Record<string, number>,
	/** Halo around lit nodes: radius = r + gap + grow * glow; alpha = base + boost * glow. */
	halo: { gap: 3, grow: 3, alpha: 0.1, boost: 0.22 },
	/** Selected / focused ring. */
	ring: { gap: 6, width: 1.5 },
	/** Links. */
	line: { width: 1.2, hotWidth: 1.8, hotAlpha: 0.8 },
	/** Light comets on the links. */
	comet: { width: 2.2, head: 2.2, tail: 0.22, alpha: 0.75 },
	/** Geo layout: lat orders rows (north on top), lng orders a row (west on the left). */
	layout: { maxGapX: 180, maxGapY: 110, aspect: 1.6, linkGapX: 110, linkGapY: 56 },
};
export type SceneConfig = typeof SCENE_CONFIG;
