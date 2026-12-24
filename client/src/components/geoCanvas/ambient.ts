/**
 * Ambient constellation behind the geo canvas graph.
 *
 * Idle (empty input): star-like nodes pop in one by one and wire themselves into a living
 * plexus — links draw out between near neighbors, signal comets hop along chains, and the
 * field breathes on a slow flow.
 * Typing: the field turns toward the words. Each word node pulls a swarm of nearby stars,
 * live beams connect them, and energy packets stream star → word in real time. Every
 * keystroke sends a ripple out of the newest word and a burst of sparks into it.
 * After a search the field dims to a quiet backdrop. Reduced motion: a still, faint field.
 */
import { AMBIENT_CONFIG as C } from './config';

type Star = { x: number; y: number; vx: number; vy: number; z: number; seed: number; born: number };
type Signal = { path: number[]; t0: number };
type Spark = { i: number; to: string; t0: number };
type Ripple = { x: number; y: number; t0: number };
export type Anchor = { id: string; x: number; y: number };

import { clamp01, ease } from './ease';
const { outCubic, outBack } = ease;
const COS_TILT = Math.cos(C.tilt);
const SIN_TILT = Math.sin(C.tilt);
const rnd = Math.random; // ui-random

export function createAmbient(ctx: CanvasRenderingContext2D, reducedMotion: boolean) {
	let W = 0;
	let H = 0;
	let stars: Star[] = [];
	let signals: Signal[] = [];
	let sparks: Spark[] = [];
	let ripples: Ripple[] = [];
	let nextSignal = 0;
	/** 0..1 field strength; 0..1 pull toward the words. Both glide. */
	let level = 0;
	let pull = 0;
	/** How formed the globe is (0 scattered, 1 globe). Only an empty input gathers it. */
	let shape = 1;
	/** Idle shape: a slowly turning globe. Star i's home on a unit sphere, and the globe's edges. */
	let home: [number, number, number][] = [];
	let shapeEdges: [number, number][] = [];
	let hadAnchors = false;
	/** Time left (ms) of the quick settle after a resize. */
	let settle = 0;
	/** Globe spin for this frame (set once per step). */
	let spin = { c: 1, s: 0, R: 0 };
	const depth = (d: number) => 0.35 + 0.65 * d;
	/** Projected home of star i at time now: x, y and depth 0..1 (1 = front). */
	function homeAt(i: number) {
		const [x, y, z] = home[i];
		const { c, s, R } = spin;
		const rx = x * c - z * s;
		const rz = x * s + z * c;
		// Tilt the axis a little so the poles show.
		const ty = y * COS_TILT - rz * SIN_TILT;
		const tz = y * SIN_TILT + rz * COS_TILT;
		return { x: W / 2 + rx * R, y: H * C.shapeY + ty * R, z: depth((tz + 1) / 2) };
	}

	/** Nearest word within reach of star s, or null. */
	function searchNearestAnchorByStar(s: Star, anchors: Anchor[]) {
		let best: Anchor | null = null;
		let bd = C.reach * C.reach;
		for (const p of anchors) {
			const d = (p.x - s.x) ** 2 + (p.y - s.y) ** 2;
			if (d < bd) {
				bd = d;
				best = p;
			}
		}
		return best && { a: best, d: Math.sqrt(bd) };
	}

	function resize(width: number, height: number) {
		// Same size (theme flip, the observer's first call) or hidden: nothing moves.
		if (!width || !height || (width === W && height === H)) return;
		const sx = width / (W || width);
		const sy = height / (H || height);
		W = width;
		H = height;
		if (stars.length) settle = C.settleMs;
		const n = Math.round(Math.min(C.maxStars, Math.max(C.minStars, (W * H) / C.areaPerStar)));
		const old = stars;
		stars = Array.from({ length: n }, (_, i) => {
			const keep = old[i];
			if (keep) return { ...keep, x: keep.x * sx, y: keep.y * sy };
			return {
				x: rnd() * W,
				y: rnd() * H,
				vx: (rnd() - 0.5) * C.drift,
				vy: (rnd() - 0.5) * C.drift,
				z: depth(rnd()),
				seed: rnd() * 1000,
				born: -1,
			};
		});
		// Fibonacci sphere: even points; edges to the 3 nearest on the sphere.
		home = stars.map((_, i) => {
			const y = 1 - (2 * (i + 0.5)) / n;
			const r = Math.sqrt(1 - y * y);
			const a = i * Math.PI * (3 - Math.sqrt(5));
			return [Math.cos(a) * r, y, Math.sin(a) * r];
		});
		const seen = new Set<string>();
		shapeEdges = [];
		home.forEach((p, i) => {
			home
				.map((q, j) => ({ j, d: (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 }))
				.filter((o) => o.j !== i)
				.sort((a, b) => a.d - b.d)
				.slice(0, 3)
				.forEach(({ j }) => {
					const key = i < j ? `${i}-${j}` : `${j}-${i}`;
					if (!seen.has(key)) seen.add(key) && shapeEdges.push([Math.min(i, j), Math.max(i, j)]);
				});
		});
		signals = [];
		sparks = [];
	}

	/** Stars closest to (x, y), nearest first. */
	function nearest(x: number, y: number, k: number) {
		return stars
			.map((s, i) => ({ i, d: (s.x - x) ** 2 + (s.y - y) ** 2 }))
			.sort((a, b) => a.d - b.d)
			.slice(0, k)
			.map((o) => o.i);
	}

	/** A key went down: ripple out of the newest word and pull a burst of sparks into it. */
	function keystroke(at: Anchor | undefined, now: number) {
		if (reducedMotion || !at || !stars.length) return;
		ripples.push({ x: at.x, y: at.y, t0: now });
		for (const i of nearest(at.x, at.y, C.sparksPerKey)) sparks.push({ i, to: at.id, t0: now });
		if (sparks.length > 80) sparks = sparks.slice(-80);
		if (ripples.length > 6) ripples = ripples.slice(-6);
	}

	function step(now: number, dt: number, anchors: Anchor[], target: number, gather: boolean) {
		const k = 1 - Math.exp(-dt / C.levelTau);
		level += (target - level) * k;
		pull += ((anchors.length ? 1 : 0) - pull) * k;
		// The globe re-forms only when the input is cleared; after a search the stars stay scattered.
		shape += ((gather && !anchors.length ? 1 : 0) - shape) * k;
		const a = reducedMotion ? 0.6 : now * C.spin;
		spin = { c: Math.cos(a), s: Math.sin(a), R: Math.min(W, H) * C.shapeSize };
		if (anchors.length && !hadAnchors && shape > 0.5 && !reducedMotion) {
			// Typing starts: the globe bursts open, stars fly out from its center.
			for (const s of stars) {
				const dx = s.x - W / 2;
				const dy = s.y - H * C.shapeY;
				const d = Math.hypot(dx, dy) || 1;
				s.vx += (dx / d) * C.burst * (0.6 + rnd() * 0.8);
				s.vy += (dy / d) * C.burst * (0.6 + rnd() * 0.8);
			}
		}
		hadAnchors = anchors.length > 0;
		const form = shape;
		if (reducedMotion) {
			stars.forEach((s, i) => {
				const h = homeAt(i);
				[s.x, s.y, s.z] = [h.x, h.y, h.z];
			});
			return;
		}
		const f = dt / 16;
		const quick = settle > 0 && form > 0.5 ? 1 - Math.exp(-dt / C.settleTau) : 0;
		settle = Math.max(0, settle - dt);
		stars.forEach((s, i) => {
			// After a resize: glide straight home (no spring, so no overshoot).
			if (quick) {
				const h = homeAt(i);
				s.x += (h.x - s.x) * quick;
				s.y += (h.y - s.y) * quick;
				s.z += (h.z - s.z) * quick;
				s.vx = s.vy = 0;
				return;
			}
			// Slow curl-ish flow: each star wanders on its own phase.
			const a = Math.sin(now * 0.00021 + s.seed) * Math.PI + Math.cos(now * 0.00013 + s.seed * 2);
			s.vx += Math.cos(a) * C.flow * f;
			s.vy += Math.sin(a) * C.flow * f;
			// Typing: orbit the nearest word, inside its reach.
			if (pull > 0.01 && anchors.length) {
				const near = searchNearestAnchorByStar(s, anchors);
				if (near) {
					const d = near.d || 1;
					const dx = (near.a.x - s.x) / d;
					const dy = (near.a.y - s.y) / d;
					const want = d - C.orbit; // settle on a ring, not on the node
					s.vx += (dx * want * C.attract - dy * C.swirl) * pull * f;
					s.vy += (dy * want * C.attract + dx * C.swirl) * pull * f;
				}
			}
			if (form > 0.01) {
				// Gather: spring home onto the turning globe; depth follows the globe.
				const h = homeAt(i);
				s.vx += (h.x - s.x) * C.spring * form * form * f;
				s.vy += (h.y - s.y) * C.spring * form * form * f;
				s.z += (h.z - s.z) * 0.05 * f;
			}
			// Damping per 16 ms, so the spring stays calm at the 12 fps idle rate too.
			const damp = Math.pow(C.damping, f);
			s.vx *= damp;
			s.vy *= damp;
			s.x += s.vx * s.z * f;
			s.y += s.vy * s.z * f;
			// Wrap only while scattered: a star flying home onto the globe never jumps sides.
			if (form < 0.5) {
				if (s.x < -20) s.x += W + 40;
				else if (s.x > W + 20) s.x -= W + 40;
				if (s.y < -20) s.y += H + 40;
				else if (s.y > H + 20) s.y -= H + 40;
			}
		});
	}

	/** Neighbor links within C.linkDist (each pair once). */
	function neighbors() {
		const out: [number, number, number][] = [];
		const max = C.linkDist * C.linkDist;
		for (let i = 0; i < stars.length; i++) {
			const a = stars[i];
			for (let j = i + 1; j < stars.length; j++) {
				const b = stars[j];
				const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
				if (d < max) out.push([i, j, Math.sqrt(d)]);
			}
		}
		return out;
	}

	/** A chain of neighbor hops for a signal comet. */
	function chain(links: [number, number, number][]) {
		const adj = new Map<number, number[]>();
		for (const [i, j] of links) {
			(adj.get(i) ?? adj.set(i, []).get(i)!).push(j);
			(adj.get(j) ?? adj.set(j, []).get(j)!).push(i);
		}
		const keys = [...adj.keys()];
		if (!keys.length) return null;
		const path = [keys[Math.floor(rnd() * keys.length)]];
		while (path.length < C.signalHops) {
			const next = (adj.get(path[path.length - 1]) || []).filter((n) => !path.includes(n));
			if (!next.length) break;
			path.push(next[Math.floor(rnd() * next.length)]);
		}
		return path.length > 1 ? path : null;
	}

	function draw(
		now: number,
		dt: number,
		colors: { star: string; accent: string; hot: string },
		alpha: (c: string, a: number) => string,
		anchors: Anchor[],
		target: number,
		gather = true,
	) {
		if (!stars.length) return;
		// Build-in: new stars light up one by one, scattered in time.
		stars.forEach((s, i) => {
			if (s.born >= 0) return;
			// Stars added by a resize join within the settle, not over the slow first build.
			const wait = settle > 0 ? rnd() * settle : (i / stars.length) * C.buildMs + rnd() * 300;
			s.born = now + (reducedMotion ? 0 : wait);
		});
		step(now, dt, anchors, target, gather);
		if (level < 0.01) return;
		const L = level;
		const born = (s: Star) =>
			now < s.born ? 0 : reducedMotion ? 1 : outBack((now - s.born) / C.popMs);
		const links = neighbors();
		const form = shape;
		// Globe edges: the idle shape, brighter on the front side.
		if (form > 0.02) {
			ctx.lineWidth = 0.8;
			for (const [i, j] of shapeEdges) {
				const a = stars[i];
				const b = stars[j];
				const grow = Math.min(born(a), born(b));
				if (grow <= 0) continue;
				ctx.strokeStyle = alpha(colors.star, C.shapeAlpha * form * L * Math.min(a.z, b.z) ** 2);
				ctx.beginPath();
				ctx.moveTo(a.x, a.y);
				ctx.lineTo(a.x + (b.x - a.x) * clamp01(grow), a.y + (b.y - a.y) * clamp01(grow));
				ctx.stroke();
			}
		}

		ctx.save();
		ctx.lineCap = 'round';
		// Plexus links: drawn out from the older star, faded by length and depth.
		ctx.lineWidth = 0.7;
		for (const [i, j, d] of links) {
			const a = stars[i];
			const b = stars[j];
			const [p, q] = a.born <= b.born ? [a, b] : [b, a];
			const grow = reducedMotion ? 1 : clamp01((now - q.born) / C.linkInMs);
			if (grow <= 0) continue;
			const fade = (1 - d / C.linkDist) ** 1.5 * Math.min(p.z, q.z) * (1 - form * 0.85);
			ctx.strokeStyle = alpha(colors.star, fade * C.linkAlpha * L * (1 - pull * 0.5));
			ctx.beginPath();
			ctx.moveTo(p.x, p.y);
			ctx.lineTo(p.x + (q.x - p.x) * outCubic(grow), p.y + (q.y - p.y) * outCubic(grow));
			ctx.stroke();
		}

		ctx.globalCompositeOperation = 'lighter';
		// Typing: beams from the swarm into each word, packets streaming along them.
		if (pull > 0.01 && anchors.length) {
			for (const s of stars) {
				const near = searchNearestAnchorByStar(s, anchors);
				if (!near) continue;
				const { a: best, d } = near;
				const fade = (1 - d / C.reach) * pull * L * s.z * born(s);
				if (fade <= 0.02) continue;
				const g = ctx.createLinearGradient(s.x, s.y, best.x, best.y);
				g.addColorStop(0, alpha(colors.accent, 0));
				g.addColorStop(1, alpha(colors.accent, fade * 0.3));
				ctx.strokeStyle = g;
				ctx.lineWidth = 0.9;
				ctx.beginPath();
				ctx.moveTo(s.x, s.y);
				ctx.lineTo(best.x, best.y);
				ctx.stroke();
				if (!reducedMotion) {
					const t = (((now / C.packetMs + s.seed) % 1) + 1) % 1;
					const e = t * t;
					ctx.fillStyle = alpha(colors.hot, fade * Math.sin(Math.PI * t));
					ctx.beginPath();
					ctx.arc(s.x + (best.x - s.x) * e, s.y + (best.y - s.y) * e, 1.3, 0, Math.PI * 2);
					ctx.fill();
				}
			}
		}

		// Signal comets hop along neighbor chains (idle: busy network; typing: fewer).
		if (!reducedMotion) {
			if (now > nextSignal && links.length) {
				const path = chain(links);
				if (path) signals.push({ path, t0: now });
				nextSignal = now + C.signalEveryMs * (1 + pull * 2) * (0.5 + rnd());
			}
			signals = signals.filter((sg) => now < sg.t0 + (sg.path.length - 1) * C.hopMs + 400);
			for (const sg of signals) {
				const t = (now - sg.t0) / C.hopMs;
				const h = Math.min(sg.path.length - 2, Math.floor(t));
				const u = clamp01(t - h);
				// Trail: the hops already passed stay lit and fade.
				for (let m = 0; m <= h; m++) {
					const a = stars[sg.path[m]];
					const b = stars[sg.path[m + 1]];
					if (!a || !b) continue;
					const end = m < h ? 1 : u;
					const fade = m < h ? clamp01(1 - (t - m - 1) / 2.5) : 1;
					ctx.strokeStyle = alpha(colors.accent, 0.3 * fade * L);
					ctx.lineWidth = 1.2;
					ctx.beginPath();
					ctx.moveTo(a.x, a.y);
					ctx.lineTo(a.x + (b.x - a.x) * end, a.y + (b.y - a.y) * end);
					ctx.stroke();
				}
				const a = stars[sg.path[h]];
				const b = stars[sg.path[h + 1]];
				if (a && b && t < sg.path.length - 1) {
					const x = a.x + (b.x - a.x) * u;
					const y = a.y + (b.y - a.y) * u;
					const r = ctx.createRadialGradient(x, y, 0, x, y, 9);
					r.addColorStop(0, alpha(colors.hot, 0.5 * L));
					r.addColorStop(1, alpha(colors.accent, 0));
					ctx.fillStyle = r;
					ctx.beginPath();
					ctx.arc(x, y, 9, 0, Math.PI * 2);
					ctx.fill();
				}
			}
		}

		// Stars: twinkling cores with a soft glow; signal-touched stars flare.
		for (const s of stars) {
			const b = born(s);
			if (b <= 0) continue;
			const tw = reducedMotion ? 1 : 0.65 + 0.35 * Math.sin(now * 0.0006 + s.seed);
			const r = (0.6 + s.z * 1.4) * b;
			ctx.fillStyle = alpha(colors.star, (0.2 + 0.4 * s.z) * tw * L);
			ctx.beginPath();
			ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
			ctx.fill();
			if (!reducedMotion && now - s.born < C.popMs) {
				// Pop flash as the star is born.
				const k = (now - s.born) / C.popMs;
				ctx.strokeStyle = alpha(colors.accent, (1 - k) * 0.3 * L);
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.arc(s.x, s.y, 2 + k * 14, 0, Math.PI * 2);
				ctx.stroke();
			}
		}

		// Keystroke ripples and sparks.
		ripples = ripples.filter((r) => now < r.t0 + C.rippleMs);
		for (const rp of ripples) {
			const k = (now - rp.t0) / C.rippleMs;
			ctx.strokeStyle = alpha(colors.accent, (1 - k) ** 2 * 0.35 * L);
			ctx.lineWidth = 1.5 * (1 - k) + 0.3;
			ctx.beginPath();
			ctx.arc(rp.x, rp.y, 6 + outCubic(k) * C.reach * 0.6, 0, Math.PI * 2);
			ctx.stroke();
		}
		sparks = sparks.filter((sp) => now < sp.t0 + C.sparkMs + 60 * (sp.i % 5));
		for (const sp of sparks) {
			const s = stars[sp.i];
			const to = anchors.find((a) => a.id === sp.to);
			if (!s || !to) continue;
			const k = clamp01((now - sp.t0 - 60 * (sp.i % 5)) / C.sparkMs);
			if (k <= 0) continue;
			const e = ease.inCubic(k);
			const x = s.x + (to.x - s.x) * e;
			const y = s.y + (to.y - s.y) * e;
			const back = Math.max(0, e - 0.18);
			ctx.strokeStyle = alpha(colors.hot, 0.5 * L);
			ctx.lineWidth = 1.6;
			ctx.beginPath();
			ctx.moveTo(s.x + (to.x - s.x) * back, s.y + (to.y - s.y) * back);
			ctx.lineTo(x, y);
			ctx.stroke();
		}
		ctx.restore();
	}

	/** Needs full frame rate while the field moves. */
	const active = () => !reducedMotion && level > 0.05;

	/** Just resized: everything glides to its new place quickly. */
	const settling = () => settle > 0;

	return { resize, keystroke, draw, active, settling };
}
