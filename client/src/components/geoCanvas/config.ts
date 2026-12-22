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

/** Ambient constellation (ambient.ts): idle plexus and the typing swarm. */
export const AMBIENT_CONFIG = {
	areaPerStar: 22000, // one star per this many px²
	minStars: 36,
	maxStars: 48,
	drift: 0.2, // start speed (px / frame)
	flow: 0.004, // wander force
	damping: 0.98,
	linkDist: 110, // neighbor link reach (px)
	linkAlpha: 0.28,
	buildMs: 5000, // idle build-in: stars appear over this time
	popMs: 1200,
	linkInMs: 1800,
	signalEveryMs: 2200, // a signal comet starts about this often
	signalHops: 4,
	hopMs: 900,
	levelTau: 900, // field fade time constant
	// Idle shape: a turning globe at the center
	shapeSize: 0.26, // radius as a share of min(width, height)
	shapeY: 0.4, // center height as a share of the height
	spin: 0.00012, // rad / ms
	tilt: 0.35, // rad
	shapeAlpha: 0.55,
	spring: 0.0016, // pull back onto the globe
	settleMs: 900, // after a resize: stars and nodes are back in place within this time
	settleTau: 150, // glide time constant while settling (ms)
	burst: 3.2, // typing starts: outward kick (px / frame)
	dimLevel: 0.22, // field strength after a search
	// Typing
	reach: 220, // a word pulls stars within this distance
	orbit: 46, // ring radius stars settle on around a word
	attract: 0.0004,
	swirl: 0.015,
	packetMs: 2600, // one energy packet star → word
	sparksPerKey: 3,
	sparkMs: 900,
	rippleMs: 1400,
};
