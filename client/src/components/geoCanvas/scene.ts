/**
 * Canvas presentation of the geo canvas page: the propagation graph (top, 70% height, max 900px)
 * and the three timelines (01 active, 02 bench, 03 raw). The scene only draws: the page owns the
 * data and calls set*(), then draw(now) every frame. Colors come from CSS vars (client/src/pages/GeoCanvas.scss).
 *
 * Motion follows the word-graph style: links grow out and retract, a node pops in (small overshoot)
 * as particles gather into it, a soft halo flares when light arrives, and a comet with a fading tail
 * travels each link slowly. Nodes and links that leave fade and shrink out.
 */
import type { Chip, ChipKind } from '../../../../helpers/geoCanvas/extract';
import type { Phase } from './queryMachine';
import { tokenStats, type TokenStats } from './tokens';
import { orderLayout, type Box } from './projection';
import { SCENE_CONFIG, AMBIENT_CONFIG, type SceneConfig } from './config';
import { createAmbient } from './ambient';
import { clamp01, ease } from './ease';

export type ResultState = 'searching' | 'matched' | 'detail' | 'none';
export type GeoNodeInput = { id: string; label: string; geoType: string; lat: number; lng: number };
export type ResultInput = {
	chipId: string;
	label: string;
	state: Exclude<ResultState, 'searching'>;
	/** Chain of geo node ids: the match first, then its parents. Empty when no match. */
	chain: string[];
};
/**
 * A node hanging under a final geo. `info` (a school, a POI) is drawn like a geo and opens its
 * detail; otherwise it is a page link (filtered listings): an outlined square that opens a tab.
 */
export type LinkNodeInput = { id: string; geoId: string; label: string; info?: boolean };
export type Hit = { type: 'result' | 'bench' | 'node'; id: string };

const GLYPH: Record<ChipKind, string> = { place: '◉', metric: '▲', dimension: '◆' };

let probe: CanvasRenderingContext2D | null = null;
/** Any CSS color (hex, oklch, color-mix…) → "rgb(r,g,b)", read once from a 1×1 canvas. */
function toRgb(css: string): string {
	probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!probe) return 'rgb(136,136,136)';
	probe.clearRect(0, 0, 1, 1);
	probe.fillStyle = css;
	probe.fillRect(0, 0, 1, 1);
	const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
	return `rgb(${r},${g},${b})`;
}

type Node = {
	id: string;
	kind: ChipKind | 'word' | 'geo' | 'link';
	/** Link nodes: the geo they hang under. */
	parent?: string;
	/** Link nodes that carry information (school, POI): drawn and opened like a geo. */
	info?: boolean;
	/** Under a link node: one row of a column, label on the right. */
	stacked?: boolean;
	label: string;
	geoType?: string;
	lat?: number;
	lng?: number;
	x: number;
	y: number;
	tx: number;
	ty: number;
	born: number;
	died: number; // Infinity while alive
	arrivals: number[];
	unmatched: boolean;
	/** Idle comet glow arriving this frame (set by the edge loop). */
	idleGlow: number;
	burst: { a: number; d: number; r: number }[];
};
type Edge = { from: string; to: string; born: number; died: number; phase: number };
type Dot = { from: string; to: string; t0: number; dur: number };
type BenchChip = Chip & { born: number; fromX: number };
type ResultChip = {
	id: string;
	label: string;
	born: number;
	resolveAt: number;
	final: ResultState;
};
type Bubble = { t0: number; x: number; text: string; sub: string };
type Rect = { x: number; y: number; w: number; h: number } & Hit;

export function createScene(
	canvas: HTMLCanvasElement,
	reducedMotion: boolean,
	cfg: SceneConfig = SCENE_CONFIG,
) {
	const MOTION = Object.fromEntries(
		Object.entries(cfg.motion).map(([k, v]) => [k, v / cfg.speed]),
	) as SceneConfig['motion'];
	const { radius: RADIUS, halo, ring, line, comet: cometCfg } = cfg;
	// Stacked rows under a link (nearby schools): row height, room kept for the labels.
	const STACK_ROW = 24;
	const STACK_W = 240;
	const ctx = canvas.getContext('2d')!;
	const ambient = createAmbient(ctx, reducedMotion);
	// Ambient time scale (typing, comets, glide). `T` scales the query animation: each query
	// compresses it so parse + results fit `cfg.queryBudgetMs` (search itself takes a few ms).
	const A = reducedMotion ? 0 : 1;
	let T = A;
	const fit = (natural: number, share: number) =>
		(T = A * Math.min(1, (cfg.queryBudgetMs * share) / Math.max(natural, 1)));
	let W = 0;
	let H = 0;
	const color: Record<string, string> = {};
	let starColors = { star: '', accent: '', hot: '' };
	let graph: Box = { x: 0, y: 0, w: 0, h: 0 };
	// `label`: the left gutter of the three rows, room for the busy spinner (read from --geo-canvas-label)
	let col = { x: 0, w: 0, label: 28, inset: 12 };
	let rows: number[] = [];

	let phase: Phase = 'idle';
	let raw: { ch: string; born: number }[] = [];
	let rawText = '';
	/** Bench chip owning each raw char (or undefined); rebuilt when raw or bench changes. */
	let owners: (BenchChip | undefined)[] = [];
	let sel: [number, number] = [0, 0];
	let caretX = 0;
	let typedAt = -Infinity;
	/** Glides, strikes and exits run until then (set by setParsed / setResults). */
	let motionUntil = -Infinity;
	let scan = { t0: 0, dur: 0 };
	let bench: BenchChip[] = [];
	let results: ResultChip[] = [];
	const nodes = new Map<string, Node>();
	let edges: Edge[] = [];
	let dots: Dot[] = [];
	let doneAt = Infinity;
	let stats: TokenStats | null = null;
	let liveStats: TokenStats | null = null;
	let bubbles: Bubble[] = [];
	const hits: Rect[] = [];
	/** Left x of raw char i (xs[len] = line width), from measured glyphs: CJK is wider than Latin. */
	let xs: number[] = [0];
	const glyphW = new Map<string, number>();
	const xAt = (i: number) => xs[Math.max(0, Math.min(i, xs.length - 1))];
	function layoutRaw() {
		ctx.font = font(15, true);
		xs = [0];
		for (const c of raw) {
			if (!glyphW.has(c.ch)) glyphW.set(c.ch, ctx.measureText(c.ch).width);
			xs.push(xs[xs.length - 1] + glyphW.get(c.ch)!);
		}
	}
	let rawScroll = 0;
	let selected = '';
	let focused = '';

	const font = (px: number, mono = false, weight = 400) =>
		`${weight} ${px}px ${mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'system-ui, sans-serif'}`;

	function resize(width: number, height: number) {
		// Above 2x the extra pixels cost fill time and are not visible on thin lines.
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		W = width;
		H = height;
		canvas.width = Math.round(W * dpr);
		canvas.height = Math.round(H * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const style = getComputedStyle(canvas);
		for (const k of [
			'bg',
			'fg',
			'muted',
			'line',
			'place',
			'metric',
			'dimension',
			'geo',
			'match',
			'miss',
			'word',
			'node',
			'link',
			'link-hot',
			'comet',
			'star',
			'star-accent',
			'star-hot',
		]) {
			color[k] = toRgb(style.getPropertyValue(`--gc-${k}`).trim() || '#888');
		}
		mixes.clear();
		starColors = { star: color.star, accent: color['star-accent'], hot: color['star-hot'] };
		// Layout sizes come from the same CSS vars the overlay uses (GeoCanvas.scss --geo-canvas-*).
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
		const size = (name: string, fallback: number) => {
			const v = style.getPropertyValue(`--geo-canvas-${name}`).trim();
			const n = parseFloat(v);
			return Number.isFinite(n) ? (v.endsWith('rem') ? n * rem : n) : fallback;
		};
		const inset = size('row-inset', 12);
		const w = Math.min(size('max', 900), W - 2 * inset);
		// Rows: one row height (--geo-canvas-control-input) plus a --geo-canvas-gap-md gap apart.
		// The raw row sits on the native input's center (GeoCanvas.scss .geo-canvas-input:
		// top = 95% - --geo-canvas-control-input - --geo-canvas-gap-md), the others stack above it.
		const gap = size('gap-md', 12);
		const rowH = size('control-input', 28);
		const rawY = H * 0.95 - gap - rowH / 2;
		rows = [2, 1, 0].map((k) => rawY - (rowH + gap) * k);
		// The graph fills the space above the rows.
		const graphY = inset;
		const graphBottom = rows[0] - rowH / 2 - gap;
		graph = { x: (W - w) / 2, y: graphY, w, h: Math.max(0, graphBottom - graphY) };
		col = { x: graph.x, w, label: size('label', 28), inset };
		ambient.resize(W, H);
		ctx.font = font(15, true);
		glyphW.clear();
		layoutRaw();
		layoutInputs();
		layoutGeo();
	}

	// ---------- node / edge lifecycle ----------

	function makeNode(id: string, kind: Node['kind'], label: string, born: number): Node {
		const x = graph.x + graph.w / 2;
		const y = graph.y + 44;
		const burst = Array.from({ length: 14 }, (_, i) => ({
			a: (i / 14) * Math.PI * 2 + Math.random() * 0.5, // ui-random
			d: 22 + Math.random() * 26, // ui-random
			r: 0.8 + Math.random() * 1.2, // ui-random
		}));
		return {
			id,
			kind,
			label,
			x,
			y,
			tx: x,
			ty: y,
			born,
			died: Infinity,
			arrivals: [],
			unmatched: false,
			idleGlow: 0,
			burst,
		};
	}

	/** Keep nodes whose id stays, add new ones, let the rest fade out. `only` limits it to one layer. */
	function syncNodes(next: Node[], now: number, only: (n: Node) => boolean) {
		const ids = new Set(next.map((n) => n.id));
		for (const n of nodes.values()) {
			if (only(n) && !ids.has(n.id) && n.died === Infinity) n.died = now;
		}
		for (const n of next) {
			const old = nodes.get(n.id);
			if (old && old.died === Infinity) old.label = n.label;
			else nodes.set(n.id, n);
		}
	}

	function retireEdges(now: number) {
		for (const e of edges) if (e.died === Infinity) e.died = now;
	}

	function addEdge(from: string, to: string, born: number) {
		const live = edges.find((e) => e.from === from && e.to === to && e.died === Infinity);
		if (live) return;
		edges.push({ from, to, born, died: Infinity, phase: (edges.length * 0.37) % 1 });
	}

	// ---------- data in ----------

	function setPhase(next: Phase) {
		phase = next;
	}

	// Voice input on: the input row shows the typing wave until it stops.
	let listening = false;
	function setListening(on: boolean) {
		listening = on;
	}

	/** Mirror the input: keep birth times of unchanged chars so only new ones animate in. */
	function setRaw(value: string, start: number, end: number, now: number) {
		const old = rawText;
		if (old !== value) {
			let pre = 0;
			while (pre < old.length && pre < value.length && old[pre] === value[pre]) pre++;
			let suf = 0;
			while (
				suf < old.length - pre &&
				suf < value.length - pre &&
				old[old.length - 1 - suf] === value[value.length - 1 - suf]
			)
				suf++;
			const inserted = [...value.slice(pre, value.length - suf)].map((ch, i) => ({
				ch,
				born: now + i * 18 * A,
			}));
			raw = [...raw.slice(0, pre), ...inserted, ...raw.slice(raw.length - suf)];
			rawText = value;
			layoutRaw();
			owners = [];
			typedAt = now;
			liveStats = tokenStats(value, []);
			// Typing: words stream in at the end. Nothing already on the canvas moves or re-enters:
			// word i keeps its slot and only its label updates; a new word takes the next slot
			// and links from the previous one; deleted trailing words fade out.
			if (phase === 'typing' || phase === 'idle') {
				streamWords(value, now);
				if (inserted.length) {
					const tail = nodes.get(`w:${(value.match(/\S+/g)?.length ?? 0) - 1}`);
					if (tail) ambient.keystroke({ id: tail.id, x: tail.tx, y: tail.ty }, now);
				}
			}
		}
		sel = [start, end];
		const x = xAt(end);
		const room = col.w - col.label - 24;
		if (x - rawScroll > room) rawScroll = x - room;
		if (x < rawScroll) rawScroll = Math.max(0, x - 40);
	}

	/** Fixed stream slot of word i: left to right, wrapping into rows; never depends on the count. */
	function streamSlot(i: number) {
		const slotW = 96;
		const perRow = Math.max(1, Math.floor((graph.w - 40) / slotW));
		return {
			x: graph.x + 20 + slotW * (i % perRow) + slotW / 2,
			y: graph.y + 54 + Math.floor(i / perRow) * 36,
		};
	}

	function streamWords(value: string, now: number) {
		if (bench.length || results.length) {
			// A new query starts: the last run's chips, geos and links leave once.
			bench = [];
			results = [];
			dots = [];
			doneAt = Infinity;
			retireEdges(now);
			for (const n of nodes.values()) if (n.kind !== 'word' && n.died === Infinity) n.died = now;
		}
		const words = [...value.matchAll(/\S+/g)].map((m) => m[0]);
		words.forEach((word, i) => {
			const id = `w:${i}`;
			const live = nodes.get(id);
			if (live && live.died === Infinity) {
				live.label = word;
				return;
			}
			const node = makeNode(id, 'word', word, now);
			const p = streamSlot(i);
			[node.x, node.y, node.tx, node.ty] = [p.x, p.y, p.x, p.y];
			nodes.set(id, node);
			if (i > 0) addEdge(`w:${i - 1}`, id, now);
		});
		for (const n of nodes.values()) {
			if (n.kind !== 'word' || n.died !== Infinity) continue;
			if (Number(n.id.slice(2)) >= words.length) {
				n.died = now;
				for (const e of edges) if (e.to === n.id && e.died === Infinity) e.died = now;
			}
		}
	}

	/** Bench line: chips fly out of the raw line one by one. Returns ms until the line is solid. */
	function setParsed(chips: Chip[], now: number) {
		fit(Math.max(400, chips.length * MOTION.chipStep) + 450, 0.3);
		const step = MOTION.chipStep * T;
		scan = { t0: now, dur: Math.max(400 * T, chips.length * step) };
		motionUntil = now + scan.dur + (MOTION.strike + MOTION.exit) * T;
		bench = chips.map((chip, i) => ({
			...chip,
			born: now + (i + 1) * step,
			fromX: xAt(chip.start),
		}));
		owners = [];
		for (const b of bench) {
			for (const [a, z] of b.spans || [[b.start, b.end]]) for (let i = a; i < z; i++) owners[i] = b;
		}
		retireEdges(now);
		dots = [];
		results = [];
		doneAt = Infinity;
		syncNodes(
			bench.map((c) => makeNode(c.id, c.kind, c.label, c.born + 120 * T)),
			now,
			() => true,
		);
		// A replaced chip is struck through when its replacement lands; its node fades then.
		for (const b of bench) {
			if (!b.supersededBy) continue;
			const by = bench.find((x) => x.id === b.supersededBy);
			const node = nodes.get(b.id);
			if (by && node) node.died = by.born + MOTION.strike * T;
		}
		layoutInputs();
		return scan.dur + 450 * T;
	}

	/**
	 * Active line + graph. Each result searches, resolves, then links grow chip → geo → parents,
	 * each geo pops in as its link arrives, and a slow light dot runs the chain.
	 * Returns ms until the last dot arrives.
	 */
	function setResults(
		list: ResultInput[],
		geos: GeoNodeInput[],
		now: number,
		links: LinkNodeInput[] = [],
	) {
		// Natural length of the schedule below (at T = 1), so the whole run fits the budget.
		const hops = Math.max(1, ...list.map((r) => r.chain.length)) - 1;
		const leg = MOTION.linkIn + MOTION.travel;
		const chains = 380 + Math.max(0, list.length - 1) * 420 + hops * MOTION.hop + leg;
		const filters = bench.some((c) => c.kind !== 'place' && !c.supersededBy) ? leg : 0;
		const linked = links.length ? (links.length - 1) * 200 + leg : 0;
		fit(chains + filters + linked + 200, 0.7);
		const geoById = new Map(geos.map((g) => [g.id, g]));
		const next: Node[] = [];
		dots = [];
		retireEdges(now);
		let last = now;
		results = list.map((r, i) => {
			const resolveAt = now + (380 + i * 420) * T;
			let t = resolveAt;
			let from = r.chipId;
			for (const id of r.chain) {
				const g = geoById.get(id)!;
				const node =
					next.find((n) => n.id === id) ||
					Object.assign(makeNode(id, 'geo', g.label, t + MOTION.linkIn * T), {
						geoType: g.geoType,
						lat: g.lat,
						lng: g.lng,
					});
				if (!next.includes(node)) next.push(node);
				addEdge(from, id, t);
				const arrive = t + (MOTION.linkIn + MOTION.travel) * T;
				dots.push({ from, to: id, t0: t + MOTION.linkIn * T, dur: MOTION.travel * T });
				node.arrivals.push(arrive);
				last = Math.max(last, arrive);
				t += MOTION.hop * T;
				from = id;
			}
			const chipNode = nodes.get(r.chipId);
			if (chipNode) chipNode.unmatched = !r.chain.length;
			return {
				id: r.chipId,
				label: r.label,
				born: now + i * 120 * T,
				resolveAt,
				final: r.state,
			};
		});
		syncNodes(next, now, (n) => n.kind === 'geo');
		// Keep arrival times on geo nodes that stayed from the last query.
		for (const n of next) {
			const live = nodes.get(n.id)!;
			if (live !== n) live.arrivals = n.arrivals;
		}
		// Each filter / metric chip links to every final geo (the active matches) once its light lands.
		const finals = [...new Set(list.filter((r) => r.chain.length).map((r) => r.chain[0]))];
		const extras = bench.filter((c) => c.kind !== 'place' && !c.supersededBy);
		for (const id of finals) {
			const geo = nodes.get(id)!;
			const t = geo.arrivals[0] ?? last;
			for (const chip of extras) {
				addEdge(chip.id, id, t);
				dots.push({ from: chip.id, to: id, t0: t + MOTION.linkIn * T, dur: MOTION.travel * T });
				last = Math.max(last, t + (MOTION.linkIn + MOTION.travel) * T);
			}
			if (extras.length) geo.arrivals.push(t + (MOTION.linkIn + MOTION.travel) * T);
		}
		// Filtered listing links grow out of their geo after the filters have landed on it.
		const linkNodes: Node[] = [];
		links.forEach((l, i) => {
			// The parent is a geo, or a link made just before (schools under the "rent" link).
			const geo = linkNodes.find((n) => n.id === l.geoId) || nodes.get(l.geoId);
			if (!geo) return;
			const t = Math.max(...geo.arrivals, now) + i * 200 * T;
			const node = Object.assign(makeNode(l.id, 'link', l.label, t + MOTION.linkIn * T), {
				parent: l.geoId,
				info: !!l.info,
				stacked: geo.kind === 'link',
			});
			const arrive = t + (MOTION.linkIn + MOTION.travel) * T;
			node.arrivals.push(arrive);
			linkNodes.push(node);
			addEdge(l.geoId, l.id, t);
			dots.push({ from: l.geoId, to: l.id, t0: t + MOTION.linkIn * T, dur: MOTION.travel * T });
			last = Math.max(last, arrive);
		});
		syncNodes(linkNodes, now, (n) => n.kind === 'link');
		for (const n of linkNodes) {
			const live = nodes.get(n.id)!;
			if (live !== n) live.arrivals = n.arrivals;
		}
		layoutGeo();
		doneAt = last + MOTION.glow * T;
		motionUntil = Math.max(motionUntil, doneAt + MOTION.exit * T);
		const lineDone = results.length ? results[results.length - 1].resolveAt : now;
		return { total: last - now + 200 * T, lineDone: lineDone - now };
	}

	/** Final counts; a bubble rises from the raw line with what was saved. */
	function setStats(s: TokenStats, now: number) {
		stats = s;
		const width = Math.min(xAt(raw.length), col.w - col.label - 40);
		bubbles.push({
			t0: now,
			x: col.x + col.label + width / 2,
			text: `−${s.saved} tokens`,
			sub: `${s.rawTokens} → ${s.sentTokens} · ${s.pct}% saved`,
		});
	}

	function select(id: string) {
		selected = id;
	}
	function focus(id: string) {
		focused = id;
	}

	// ---------- layout ----------

	/** Input layer: words / chips in a row along the top of the graph, in query order. */
	function layoutInputs() {
		for (const n of nodes.values()) {
			if (n.kind !== 'word' || n.died !== Infinity) continue;
			const p = streamSlot(Number(n.id.slice(2)));
			[n.x, n.y, n.tx, n.ty] = [p.x, p.y, p.x, p.y];
		}
		const list = [...nodes.values()].filter(
			(n) =>
				(n.kind === 'place' || n.kind === 'metric' || n.kind === 'dimension') &&
				n.died === Infinity,
		);
		// Inset so edge labels stay inside the box on narrow screens.
		const inset = Math.min(48, graph.w * 0.08);
		const gap = (graph.w - inset * 2) / Math.max(1, list.length - 1);
		list.forEach((n, i) => {
			n.tx = list.length === 1 ? graph.x + graph.w / 2 : graph.x + inset + gap * i;
			n.ty = graph.y + 54 + (list.length > 6 ? (i % 2) * 22 : 0);
			if (n.born > performance.now() || reducedMotion) [n.x, n.y] = [n.tx, n.ty];
		});
	}

	/** Geo layer: lat/lng only orders the nodes (north on top, west on the left), centered with even gaps. */
	function layoutGeo() {
		const list = [...nodes.values()].filter((n) => n.kind === 'geo' && n.died === Infinity);
		if (!list.length) return;
		const linkList = [...nodes.values()].filter((n) => n.kind === 'link' && n.died === Infinity);
		const stackOf = (id: string) => linkList.filter((n) => n.stacked && n.parent === id);
		const rows = Math.max(0, ...linkList.map((n) => stackOf(n.id).length));
		const below = linkList.length ? cfg.layout.linkGapY + 24 + rows * STACK_ROW : 0;
		const box = { x: graph.x + 60, y: graph.y + 120, w: graph.w - 120, h: graph.h - 170 - below };
		const pts = orderLayout(list as { lat: number; lng: number }[], box, cfg.layout);
		list.forEach((n, i) => {
			[n.tx, n.ty] = [pts[i].x, pts[i].y];
			if (n.born > performance.now() || reducedMotion) [n.x, n.y] = [n.tx, n.ty];
		});
		// Link nodes fan out in a row under their geo (labels staggered so they don't collide).
		for (const geo of list) {
			const kids = linkList.filter((n) => !n.stacked && n.parent === geo.id);
			const gap = Math.min(cfg.layout.linkGapX, (graph.w - 40) / Math.max(1, kids.length));
			kids.forEach((n, i) => {
				const x = geo.tx + (i - (kids.length - 1) / 2) * gap;
				n.tx = Math.min(graph.x + graph.w - 44, Math.max(graph.x + 44, x));
				n.ty = geo.ty + cfg.layout.linkGapY + (i % 2) * 18;
				if (n.born > performance.now() || reducedMotion) [n.x, n.y] = [n.tx, n.ty];
			});
		}
		// Nodes under a link (nearby schools) stack in a column, one per row, label on the right:
		// long names never collide.
		for (const parent of linkList) {
			const x = Math.max(graph.x + 20, Math.min(parent.tx, graph.x + graph.w - STACK_W));
			stackOf(parent.id).forEach((n, i) => {
				n.tx = x;
				n.ty = parent.ty + 40 + i * STACK_ROW;
				if (n.born > performance.now() || reducedMotion) [n.x, n.y] = [n.tx, n.ty];
			});
		}
	}

	// ---------- drawing helpers ----------

	// Glides are time-based, so they look the same at 30 fps and at the 12 fps idle rate.
	let lastDraw = 0;
	let frameDt = 16;
	/** Share of the remaining distance to cover this frame for a glide with time constant `tau` ms. */
	const glideStep = (tau: number) => 1 - Math.exp(-frameDt / tau);

	const kindColor = (kind: string) => color[kind] || color.fg;
	// Colors are plain "r,g,b" from toRgb; alpha builds each rgba() string once (cheap for the
	// canvas to parse, unlike color-mix()).
	const mixes = new Map<string, string>();
	const alpha = (c: string, a: number) => {
		const pct = Math.round(clamp01(a) * 100);
		const key = `${c}|${pct}`;
		let mix = mixes.get(key);
		if (!mix) {
			mix = `rgba(${c.slice(4, -1)},${pct / 100})`;
			mixes.set(key, mix);
		}
		return mix;
	};
	/** Animation length, 0 under reduced motion (1 keeps the ratio finite: it jumps to the end). */
	const dur = (ms: number) => ms * T || 1;

	function roundRect(x: number, y: number, w: number, h: number, r: number) {
		ctx.beginPath();
		ctx.roundRect(x, y, w, h, r);
	}

	/** Point on the link curve (vertical S-curve) at t in 0..1. */
	function curve(a: Node, b: Node, t: number) {
		const midY = (a.y + b.y) / 2;
		const u = 1 - t;
		return {
			x: u * u * u * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t * t * t * b.x,
			y: u * u * u * a.y + 3 * u * u * t * midY + 3 * u * t * t * midY + t * t * t * b.y,
		};
	}

	/** The curve from a to t (0..1), as one native bezier (de Casteljau split, no sampling). */
	function strokeCurve(a: Node, b: Node, t: number) {
		const midY = (a.y + b.y) / 2;
		const lerp = (p: number, q: number) => p + (q - p) * t;
		// Control points: P0 = a, P1 = (a.x, midY), P2 = (b.x, midY), P3 = b.
		const [x01, y01] = [a.x, lerp(a.y, midY)];
		const [x12, y12] = [lerp(a.x, b.x), midY];
		const x012 = lerp(x01, x12);
		const y012 = lerp(y01, y12);
		const end = curve(a, b, t);
		ctx.beginPath();
		ctx.moveTo(a.x, a.y);
		ctx.bezierCurveTo(x01, y01, x012, y012, end.x, end.y);
		ctx.stroke();
	}

	/** Node presence 0..1 (pop in with overshoot, fade out on exit). */
	function presence(n: Node, now: number) {
		if (now < n.born) return { a: 0, s: 0 };
		const k = (now - n.born) / dur(MOTION.pop);
		const out = n.died === Infinity ? 0 : ease.outCubic((now - n.died) / dur(MOTION.exit));
		return { a: Math.min(1, k * 2) * (1 - out), s: ease.outBack(k) * (1 - out) };
	}

	/** Halo flare 0..1 after the latest light arrival, plus idle comets arriving. */
	function glowOf(n: Node, now: number) {
		let g = 0;
		for (const t of n.arrivals)
			if (now >= t) g = Math.max(g, Math.sin(Math.PI * clamp01((now - t) / dur(MOTION.glow))));
		return clamp01(g);
	}

	/** Idle comet on an edge: head 0..1 while moving, else null; glow at the target after. */
	function comet(e: Edge, now: number): { head: number | null; glow: number } {
		if (reducedMotion || now < doneAt || e.died !== Infinity) return { head: null, glow: 0 };
		const c =
			(((((now - doneAt) / MOTION.cometPeriod + e.phase) % 1) + 1) % 1) * MOTION.cometPeriod;
		if (c < MOTION.cometTravel) return { head: ease.inOutSine(c / MOTION.cometTravel), glow: 0 };
		return {
			head: null,
			glow: Math.sin(Math.PI * clamp01((c - MOTION.cometTravel) / MOTION.glow)),
		};
	}

	/** A light comet: white-hot head, tail fading back along the link. */
	function drawComet(a: Node, b: Node, head: number, fade: number) {
		const tail = Math.max(0, head - cometCfg.tail);
		const steps = 5;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.lineCap = 'round';
		ctx.lineWidth = cometCfg.width;
		for (let s = 0; s < steps; s++) {
			const p0 = curve(a, b, tail + ((head - tail) * s) / steps);
			const p1 = curve(a, b, tail + ((head - tail) * (s + 1)) / steps);
			ctx.strokeStyle = alpha(color.comet, ((s + 1) / steps) * 0.8 * fade);
			ctx.beginPath();
			ctx.moveTo(p0.x, p0.y);
			ctx.lineTo(p1.x, p1.y);
			ctx.stroke();
		}
		const p = curve(a, b, head);
		ctx.fillStyle = alpha(color.comet, fade);
		ctx.beginPath();
		ctx.arc(p.x, p.y, cometCfg.head, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	}

	// ---------- graph ----------

	function drawGraph(now: number) {
		ctx.strokeStyle = color.line;
		ctx.lineWidth = 1;

		for (const n of nodes.values()) {
			const k = reducedMotion
				? 1
				: glideStep(ambient.settling() ? AMBIENT_CONFIG.settleTau : MOTION.glide);
			n.x += (n.tx - n.x) * k;
			n.y += (n.ty - n.y) * k;
			n.idleGlow = 0;
		}
		// Links: grow out from the source, retract into it on exit.
		edges = edges.filter((e) => now < e.died + MOTION.exit * T + 16);
		for (const e of edges) {
			const a = nodes.get(e.from);
			const b = nodes.get(e.to);
			if (!a || !b || now < e.born) continue;
			const grow = ease.outCubic((now - e.born) / dur(MOTION.linkIn));
			const gone = e.died === Infinity ? 0 : ease.outCubic((now - e.died) / dur(MOTION.exit));
			const g = grow * (1 - gone);
			if (g <= 0.001) continue;
			const hot = selected && (e.from === selected || e.to === selected);
			ctx.strokeStyle = hot ? alpha(color['link-hot'], line.hotAlpha) : color.link;
			ctx.lineWidth = hot ? line.hotWidth : line.width;
			ctx.globalAlpha = Math.min(1, g * 3);
			strokeCurve(a, b, g);
			ctx.globalAlpha = 1;
			const c = comet(e, now);
			if (c.head !== null) drawComet(a, b, c.head, cometCfg.alpha);
			b.idleGlow = Math.max(b.idleGlow, c.glow);
		}
		// First-pass light dots along the chain (slow, eased).
		dots = dots.filter((d) => now < d.t0 + d.dur + 50);
		if (!reducedMotion) {
			for (const d of dots) {
				if (now < d.t0) continue;
				const a = nodes.get(d.from);
				const b = nodes.get(d.to);
				if (a && b) drawComet(a, b, ease.inOutSine((now - d.t0) / d.dur), 1);
			}
		}
		// Nodes.
		for (const [id, n] of nodes) {
			if (n.died !== Infinity && now > n.died + MOTION.exit * T) {
				nodes.delete(id);
				continue;
			}
			drawNode(n, now);
		}
	}

	function drawNode(n: Node, now: number) {
		// Particles gather into the node just before it pops.
		const k = (now - (n.born - MOTION.converge * T)) / dur(MOTION.converge);
		if (!reducedMotion && k > 0 && k < 1 && n.died === Infinity) {
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			ctx.fillStyle = color.comet;
			for (const p of n.burst) {
				const d = p.d * (1 - ease.inCubic(k));
				ctx.globalAlpha = Math.min(1, k * 4) * 0.8;
				ctx.beginPath();
				ctx.arc(n.x + Math.cos(p.a) * d, n.y + Math.sin(p.a) * d, p.r, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		}
		const { a, s } = presence(n, now);
		if (a <= 0.001) return;
		const lit = (n.kind !== 'geo' && n.kind !== 'link') || n.arrivals.some((t) => t <= now);
		// Page links: outlined square with ↗. Info nodes (geo, school, POI): filled circle.
		const pageLink = n.kind === 'link' && !n.info;
		const r = (RADIUS[n.kind === 'geo' ? n.geoType! : n.kind] ?? 5) * s;
		// Nodes stay white; unlit (not reached yet) or unmatched ones are muted.
		const c = n.kind === 'word' ? color.word : lit && !n.unmatched ? color.node : color.muted;
		ctx.globalAlpha = a * (lit ? 1 : 0.6);
		// Soft halo: always faint on a lit node, flares a little when light lands.
		const glow = reducedMotion ? 0 : Math.max(glowOf(n, now), n.idleGlow);
		if (lit && n.kind !== 'word') {
			ctx.fillStyle = alpha(c, halo.alpha + halo.boost * glow);
			ctx.beginPath();
			ctx.arc(n.x, n.y, r + halo.gap + halo.grow * glow, 0, Math.PI * 2);
			ctx.fill();
		}
		if (pageLink) {
			const side = Math.max(0, r) * 2;
			ctx.strokeStyle = lit ? color.dimension : color.muted;
			ctx.lineWidth = 1.5;
			roundRect(n.x - side / 2, n.y - side / 2, side, side, 2);
			ctx.fillStyle = color.bg || 'transparent';
			ctx.fill();
			ctx.stroke();
		} else {
			ctx.fillStyle = c;
			ctx.beginPath();
			ctx.arc(n.x, n.y, Math.max(0, r), 0, Math.PI * 2);
			ctx.fill();
		}
		if (n.id === selected || n.id === focused) {
			ctx.strokeStyle = color.node;
			ctx.lineWidth = ring.width;
			ctx.beginPath();
			ctx.arc(n.x, n.y, r + ring.gap, 0, Math.PI * 2);
			ctx.stroke();
		}
		const below = n.kind === 'geo' || n.kind === 'link';
		if (n.stacked) {
			// Row label on the right, cut to the graph edge.
			ctx.font = font(11, false, 400);
			ctx.fillStyle = lit ? color.fg : color.muted;
			ctx.textAlign = 'left';
			const x = n.x + r + 8;
			const room = graph.x + graph.w - x - 8;
			let text = n.label;
			while (text.length > 4 && ctx.measureText(text).width > room) text = text.slice(0, -2);
			if (text !== n.label) text = `${text.trimEnd()}…`;
			ctx.fillText(text, x, n.y + 4);
			ctx.globalAlpha = 1;
			if (n.died === Infinity) {
				const w = Math.min(room, ctx.measureText(text).width) + r + 22;
				hits.push({ x: n.x - 14, y: n.y - 11, w, h: 22, type: 'node', id: n.id });
			}
			return;
		}
		ctx.font = font(
			n.kind === 'geo' && n.geoType === 'state' ? 13 : n.kind === 'link' ? 11 : 12,
			false,
			n.kind === 'geo' ? 500 : 400,
		);
		ctx.fillStyle = lit ? color.fg : color.muted;
		ctx.textAlign = 'center';
		ctx.fillStyle = pageLink && lit ? color.dimension : ctx.fillStyle;
		ctx.fillText(pageLink ? `${n.label} ↗` : n.label, n.x, n.y + (below ? r + 14 : -r - 9));
		ctx.globalAlpha = 1;
		if (n.died === Infinity)
			hits.push({ x: n.x - 14, y: n.y - 14, w: 28, h: 28, type: 'node', id: n.id });
	}

	/** Token counters, bottom of the graph box: raw live while typing, then raw → sent → saved. */
	function drawStats() {
		const s = stats && phase !== 'typing' && phase !== 'idle' ? stats : liveStats;
		if (!s || !s.rawChars) return;
		const y = graph.y + graph.h - col.inset;
		let x = col.x;
		ctx.textAlign = 'left';
		const part = (label: string, value: string, c: string) => {
			ctx.font = font(10, true);
			ctx.fillStyle = color.muted;
			ctx.fillText(label, x, y);
			x += ctx.measureText(label).width + 6;
			ctx.font = font(12, true, 600);
			ctx.fillStyle = c;
			ctx.fillText(value, x, y);
			x += ctx.measureText(value).width + 18;
		};
		part('RAW', `${s.rawChars} ch ≈${s.rawTokens} tok`, color.fg);
		if (s === stats) {
			part('SENT', `≈${s.sentTokens} tok`, color.place);
			part('SAVED', `≈${s.saved} tok · ${s.pct}%`, color.match);
		}
	}

	// ---------- timelines ----------

	/** Busy mark in the row's gutter (the rows have no label text or rule). */
	function drawRowBusy(i: number, busy: 'wave' | 'spin' | null, now: number) {
		const y = rows[i];
		// Raw (input) row: busy mark in the mic gutter on the left, where the input starts after it.
		// Other rows: at the right end, so their text starts flush at the inset.
		const ix = i === 2 ? col.x + col.label - 20 : col.x + col.w - col.label + 8;
		if (busy === 'wave') {
			// Three bars breathing in sequence: an audio-level look while keys arrive.
			for (let d = 0; d < 3; d++) {
				const h = reducedMotion ? 6 : 3 + 6 * (0.5 + 0.5 * Math.sin(now / 140 - d * 0.9));
				ctx.fillStyle = color.place;
				ctx.fillRect(ix + d * 4 - 4, y - 1 - h / 2, 2, h);
			}
		} else if (busy === 'spin') {
			const a = reducedMotion ? 0 : now / 220;
			ctx.strokeStyle = color.metric;
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.arc(ix, y - 1, 5, a, a + Math.PI * 1.3);
			ctx.stroke();
			ctx.lineWidth = 1;
		}
	}

	function chip(
		x: number,
		y: number,
		text: string,
		c: string,
		opts: {
			fill?: boolean;
			muted?: boolean;
			note?: string;
			underline?: boolean;
			a?: number;
			/** Small solid tag before the text ("not" on an excluded place). */
			tag?: { text: string; c: string };
		} = {},
	) {
		ctx.font = font(10, true);
		const tagW = opts.tag ? ctx.measureText(opts.tag.text).width + 10 : 0;
		const pad = tagW ? tagW + 4 : 0;
		ctx.font = font(13);
		const w = ctx.measureText(text).width + 18 + pad;
		ctx.globalAlpha = (opts.muted ? 0.55 : 1) * (opts.a ?? 1);
		roundRect(x, y - 12, w, 24, 12);
		ctx.fillStyle = opts.fill ? alpha(c, 0.18) : color.bg;
		ctx.fill();
		ctx.strokeStyle = c;
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.textAlign = 'left';
		if (opts.tag) {
			roundRect(x + 5, y - 8, tagW, 16, 8);
			ctx.fillStyle = opts.tag.c;
			ctx.fill();
			ctx.font = font(10, true);
			ctx.fillStyle = color.bg;
			ctx.fillText(opts.tag.text, x + 10, y + 3.5);
			ctx.font = font(13);
		}
		ctx.fillStyle = opts.muted ? color.muted : color.fg;
		ctx.fillText(text, x + 9 + pad, y + 4.5);
		if (opts.underline) ctx.fillRect(x + 9 + pad, y + 7, w - 18 - pad, 1);
		if (opts.note) {
			ctx.font = font(10, true);
			ctx.fillStyle = color.muted;
			ctx.fillText(opts.note, x + 6, y - 16);
		}
		ctx.globalAlpha = 1;
		return w;
	}

	function drawRaw(now: number) {
		const y = rows[2];
		const x0 = col.x + col.label - rawScroll;
		ctx.save();
		ctx.beginPath();
		ctx.rect(col.x + col.label - 6, y - 24, col.w - col.label + 6, 44);
		ctx.clip();
		ctx.font = font(15, true);
		ctx.textAlign = 'left';
		const [s0, s1] = sel;
		if (s1 > s0) {
			ctx.fillStyle = alpha(color.place, 0.22);
			ctx.fillRect(x0 + xAt(s0), y - 12, xAt(s1) - xAt(s0), 22);
		}
		// The word under the caret gets a thin underline.
		const text = rawText;
		if (phase === 'typing') {
			let a = s1;
			while (a > 0 && text[a - 1] !== ' ') a--;
			let b = s1;
			while (b < text.length && text[b] !== ' ') b++;
			if (b > a) {
				ctx.fillStyle = alpha(color.place, 0.45);
				ctx.fillRect(x0 + xAt(a), y + 10, xAt(b) - xAt(a), 1);
			}
		}
		const scanning = now < scan.t0 + scan.dur;
		const scanX = scanning
			? ease.inOutSine((now - scan.t0) / (scan.dur || 1)) * xAt(raw.length)
			: -1;
		raw.forEach((c, i) => {
			const t = ease.outCubic((now - c.born) / (MOTION.charIn * A || 1));
			const owner = owners[i];
			const reached = owner && (xAt(i) <= scanX || now >= owner.born);
			ctx.globalAlpha = t * (owner || !bench.length ? 1 : 0.45);
			ctx.fillStyle = reached ? kindColor(owner!.kind) : color.fg;
			const cx = x0 + xAt(i) + (1 - t) * 3;
			if (c.ch === ' ') {
				ctx.fillStyle = color.line;
				ctx.fillRect(cx + (xAt(i + 1) - xAt(i)) / 2 - 1, y, 2, 2);
			} else ctx.fillText(c.ch, cx, y + 5);
		});
		ctx.globalAlpha = 1;
		if (scanX >= 0 && !reducedMotion) {
			const grad = ctx.createLinearGradient(x0 + scanX - 40, 0, x0 + scanX, 0);
			grad.addColorStop(0, alpha(color.metric, 0));
			grad.addColorStop(1, alpha(color.metric, 0.25));
			ctx.fillStyle = grad;
			ctx.fillRect(x0 + scanX - 40, y - 12, 40, 22);
			ctx.fillStyle = color.metric;
			ctx.fillRect(x0 + scanX, y - 12, 1.5, 22);
		}
		// Caret: glides to its spot; solid while typing, a slow smooth blink when idle.
		const target = xAt(s1);
		caretX += (target - caretX) * (reducedMotion ? 1 : glideStep(70));
		const idle = now - typedAt;
		ctx.globalAlpha =
			idle < 600 || reducedMotion ? 1 : 0.55 + 0.45 * Math.cos(((idle - 600) / 1100) * Math.PI * 2);
		ctx.fillStyle = color.place;
		ctx.fillRect(x0 + caretX, y - 11, 2, 20);
		ctx.globalAlpha = 1;
		ctx.restore();
		// Debounce: a hairline fills during the 2 s pause before conversion starts.
		if (phase === 'typing' && idle > 150) {
			const k = clamp01((idle - 150) / 1850);
			ctx.fillStyle = alpha(color.metric, 0.7);
			ctx.fillRect(col.x + col.label - 4, y + 15.5, (col.w - col.label + 4) * k, 1.5);
		}
		if (!raw.length) {
			ctx.font = font(13);
			ctx.fillStyle = color.muted;
			ctx.textAlign = 'left';
			ctx.fillText('Type a place and what you want to know…', col.x + col.label + 6, y + 5);
		}
	}

	function focusRing(x: number, y: number, w: number) {
		ctx.strokeStyle = color.fg;
		roundRect(x - 3, y - 15, w + 6, 30, 15);
		ctx.stroke();
	}

	function drawBench(now: number) {
		const y = rows[1];
		let x = col.x;
		for (const b of bench) {
			const flight = 700 * T;
			if (now < b.born - flight) continue;
			const t = ease.inOutSine((now - (b.born - flight)) / (flight || 1));
			const fromX = col.x + col.label + b.fromX - rawScroll;
			const cx = fromX + (x - fromX) * t;
			const cy = rows[2] + (y - rows[2]) * t;
			const note = b.level === 'fuzzy' ? `${b.original}→` : undefined;
			const by = b.supersededBy && bench.find((x) => x.id === b.supersededBy);
			const strike = by ? ease.outCubic((now - by.born) / dur(MOTION.strike)) : 0;
			// An excluded place ("not san mateo") wears a red "not" tag instead of a strike-through.
			const excluded = b.stance === 'exclude';
			const w = chip(cx, cy, `${GLYPH[b.kind]} ${b.label}`, kindColor(b.kind), {
				note: t >= 1 ? note : undefined,
				fill: b.id === selected,
				a: (0.3 + 0.7 * t) * (1 - 0.35 * strike),
				muted: strike >= 1,
				tag: excluded ? { text: 'not', c: color.miss } : undefined,
			});
			if (strike > 0 && !excluded) {
				// Strike-through grows left → right: this chip was replaced by a later one.
				ctx.strokeStyle = color.miss;
				ctx.lineWidth = 1.5;
				ctx.beginPath();
				ctx.moveTo(cx + 6, cy);
				ctx.lineTo(cx + 6 + (w - 12) * strike, cy);
				ctx.stroke();
				ctx.lineWidth = 1;
			}
			if (t >= 1) hits.push({ x, y: y - 12, w, h: 24, type: 'bench', id: b.id });
			if (b.id === focused) focusRing(x, y, w);
			x += w + 8;
		}
	}

	function drawActive(now: number) {
		const y = rows[0];
		let x = col.x;
		for (const r of results) {
			if (now < r.born) continue;
			const state: ResultState = now >= r.resolveAt ? r.final : 'searching';
			const dots = '.'.repeat(1 + (Math.floor(now / 300) % 3));
			const text =
				state === 'searching'
					? `${r.label} ${dots}`
					: state === 'none'
						? `✕ ${r.label}`
						: `✓ ${r.label}${state === 'detail' ? ' ↗' : ''}`;
			const c = state === 'none' ? color.miss : state === 'searching' ? color.muted : color.match;
			const w = chip(x, y, text, c, {
				muted: state === 'none' || state === 'searching',
				underline: state === 'detail',
				fill: r.id === selected,
				a: ease.outCubic((now - r.born) / dur(400)),
			});
			if (state === 'detail') hits.push({ x, y: y - 12, w, h: 24, type: 'result', id: r.id });
			if (r.id === focused) focusRing(x, y, w);
			x += w + 8;
		}
	}

	/** Saved-token bubbles: rise from the raw line to the graph, sway a little, fade out. */
	function drawBubbles(now: number) {
		bubbles = bubbles.filter((b) => now < b.t0 + MOTION.bubble);
		for (const b of bubbles) {
			const k = (now - b.t0) / MOTION.bubble;
			const top = graph.y + graph.h - 60;
			const y = reducedMotion
				? rows[2] - 34
				: rows[2] - 24 + (top - (rows[2] - 24)) * ease.outCubic(k);
			const x = b.x + (reducedMotion ? 0 : Math.sin(k * Math.PI * 2.2) * 8);
			const s = reducedMotion ? 1 : ease.outBack(Math.min(1, k * 5));
			const a = Math.min(1, k * 6) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
			ctx.save();
			ctx.globalAlpha = a;
			ctx.translate(x, y);
			ctx.scale(s, s);
			ctx.font = font(14, true, 600);
			const w =
				Math.max(
					ctx.measureText(b.text).width,
					((ctx.font = font(10, true)), ctx.measureText(b.sub).width),
				) + 28;
			roundRect(-w / 2, -22, w, 44, 22);
			ctx.fillStyle = alpha(color.match, 0.14);
			ctx.fill();
			ctx.strokeStyle = alpha(color.match, 0.6);
			ctx.lineWidth = 1;
			ctx.stroke();
			ctx.textAlign = 'center';
			ctx.fillStyle = color.match;
			ctx.font = font(14, true, 600);
			ctx.fillText(b.text, 0, -2);
			ctx.fillStyle = color.fg;
			ctx.font = font(10, true);
			ctx.fillText(b.sub, 0, 13);
			ctx.restore();
		}
	}

	/** `rows`: draw the 02 bench and 03 raw rows (debug view); `reply`: leave them to the reply message. */
	let showRows = true;
	function setMode(mode: 'reply' | 'rows') {
		showRows = mode === 'rows';
	}

	function draw(now: number) {
		frameDt = Math.min(250, now - lastDraw);
		lastDraw = now;
		hits.length = 0;
		// Transparent stage: the page background shows through (theme-aware).
		ctx.clearRect(0, 0, W, H);
		const calm = phase === 'idle' || phase === 'typing';
		ambient.draw(
			now,
			frameDt,
			starColors,
			alpha,
			calm ? wordAnchors() : [],
			calm ? 1 : AMBIENT_CONFIG.dimLevel,
			// Globe only on an empty input; a search keeps the stars scattered.
			!raw.length,
		);
		drawGraph(now);
		const recent = now - typedAt < 700;
		// Chat mode: only the node tree; the reply message stands in for the keyword, bench and raw rows.
		if (showRows) {
			drawStats();
			drawRowBusy(0, phase === 'matching' || phase === 'propagating' ? 'spin' : null, now);
			drawRowBusy(1, phase === 'converting' ? 'spin' : null, now);
			drawRowBusy(2, listening || (phase === 'typing' && recent) ? 'wave' : null, now);
			drawRaw(now);
			drawBench(now);
			drawActive(now);
			drawBubbles(now);
		}
	}

	/** Live word nodes the ambient swarm flows into, in word order. */
	function wordAnchors() {
		const out: { id: string; x: number; y: number }[] = [];
		for (const n of nodes.values())
			if (n.kind === 'word' && n.died === Infinity) out.push({ id: n.id, x: n.tx, y: n.ty });
		return out.sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
	}

	/** True while something moves fast enough to need a full frame rate (typing, a run, a bubble). */
	function busy(now: number) {
		return (
			now - typedAt < 1500 ||
			now < motionUntil ||
			['converting', 'matching', 'propagating'].includes(phase) ||
			dots.length > 0 ||
			bubbles.length > 0 ||
			now < scan.t0 + scan.dur
		);
	}

	function hit(x: number, y: number): Hit | null {
		for (let i = hits.length - 1; i >= 0; i--) {
			const h = hits[i];
			if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
				return { type: h.type, id: h.id };
		}
		return null;
	}

	/** Where a live node is drawn (canvas px), to anchor its detail panel. */
	function nodeAt(id: string) {
		const n = nodes.get(id);
		return n && n.died === Infinity ? { x: n.x, y: n.y } : null;
	}

	return {
		nodeAt,
		resize,
		setPhase,
		setListening,
		setMode,
		setRaw,
		setParsed,
		setResults,
		setStats,
		select,
		focus,
		draw,
		hit,
		busy,
		/** The ambient field moves: draw at least at the ambient frame rate. */
		ambientActive: ambient.active,
	};
}

export type Scene = ReturnType<typeof createScene>;
