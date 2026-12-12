/** One ring slice. */
export interface DonutSegment {
	/** Legend text. */
	label: string;
	/** Size of the slice. Zero or negative slices are skipped. */
	value: number;
	/** Color class from the shared palette: `major`, `minor`, `safe`, `danger`, `tip`. Default: by order. */
	theme?: string;
}

/** Donut inputs. */
export interface DonutUiModel {
	/** Slices. Shares are value / sum of values. */
	segments: DonutSegment[];
	/** Big text in the hole. Default: the total. */
	centerText?: string;
	/** Small text under the center text. */
	centerLabel?: string;
	/** Ring thickness in viewBox units (box is 100). Default 14. */
	thickness?: number;
	/** Accessible name for the chart. */
	title?: string;
}

/** One drawn slice. */
export interface DonutArc {
	label: string;
	value: number;
	theme: string;
	/** Share of the total, 0 to 1. */
	share: number;
	/** Start angle in degrees, 0 is 12 o'clock, clockwise. */
	start: number;
	/** Sweep in degrees. */
	sweep: number;
	/** Ring slice path. */
	d: string;
}

export const DONUT_SIZE = 100;
export const DONUT_RADIUS = 48;
export const DONUT_THICKNESS = 14;
export const DONUT_THEMES = ['major', 'minor', 'safe', 'danger', 'tip'];
/** A full 360 degree arc collapses to a point, so one slice stops just short. */
export const DONUT_MAX_SWEEP = 359.99;

export const donutMock: DonutUiModel = {
	segments: [
		{ label: 'Organic', value: 540 },
		{ label: 'Paid', value: 260 },
		{ label: 'Referral', value: 140 },
		{ label: 'Direct', value: 60 },
	],
	centerLabel: 'Sessions',
};

function round(value: number): number {
	return Math.round(value * 1000) / 1000;
}

/** Point on a circle. 0 degrees is 12 o'clock, clockwise. */
export function donutPoint(radius: number, degrees: number): { x: number; y: number } {
	const rad = ((degrees - 90) * Math.PI) / 180;
	const c = DONUT_SIZE / 2;
	return { x: round(c + radius * Math.cos(rad)), y: round(c + radius * Math.sin(rad)) };
}

/** Ring slice path from `start` for `sweep` degrees between two radii. */
export function donutPath(outer: number, inner: number, start: number, sweep: number): string {
	const end = start + Math.min(sweep, DONUT_MAX_SWEEP);
	const large = Math.min(sweep, DONUT_MAX_SWEEP) > 180 ? 1 : 0;
	const a = donutPoint(outer, start);
	const b = donutPoint(outer, end);
	const c = donutPoint(inner, end);
	const d = donutPoint(inner, start);
	return (
		`M${a.x} ${a.y}A${outer} ${outer} 0 ${large} 1 ${b.x} ${b.y}` +
		`L${c.x} ${c.y}A${inner} ${inner} 0 ${large} 0 ${d.x} ${d.y}Z`
	);
}

/** Sum of the slices that count. */
export function donutTotal(segments: DonutSegment[]): number {
	return (segments || []).reduce((sum, s) => (s.value > 0 ? sum + s.value : sum), 0);
}

/** Slices to arcs. Slices with no value are skipped. */
export function buildDonutArcs(model: DonutUiModel): DonutArc[] {
	const total = donutTotal(model.segments);
	if (total <= 0) {
		return [];
	}
	const outer = DONUT_RADIUS;
	const inner = Math.max(
		1,
		outer - (model.thickness && model.thickness > 0 ? model.thickness : DONUT_THICKNESS),
	);
	let start = 0;
	const arcs: DonutArc[] = [];
	model.segments.forEach((s, i) => {
		if (!(s.value > 0)) {
			return;
		}
		const share = s.value / total;
		const sweep = round(share * 360);
		arcs.push({
			label: s.label,
			value: s.value,
			theme: s.theme || DONUT_THEMES[i % DONUT_THEMES.length],
			share: round(share),
			start: round(start),
			sweep,
			d: donutPath(outer, inner, start, sweep),
		});
		start += sweep;
	});
	return arcs;
}
