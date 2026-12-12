/** Chart kind. */
export type ChartType = 'line' | 'bar';

/** One data series. */
export interface ChartSeries {
	/** Legend text. */
	name: string;
	/** One value per label. Negative or missing values draw as 0. */
	values: number[];
	/** Color class from the shared palette: `major`, `minor`, `safe`, `danger`, `tip`. Default: by series order. */
	theme?: string;
}

/** Chart inputs. */
export interface ChartUiModel {
	/** `line` or `bar`. */
	type: ChartType;
	/** X axis labels. One per value. */
	labels: string[];
	/** Data series. Each one has its own legend entry and color. */
	series: ChartSeries[];
	/** Top of the Y axis. Default: the data max rounded up to a nice step. */
	max?: number;
	/** SVG height in viewBox units. Width is fixed at 600 and the SVG scales to its box. Default 240. */
	height?: number;
	/** Accessible name for the chart. */
	title?: string;
}

/** One Y axis tick. */
export interface ChartTick {
	value: number;
	label: string;
	/** Y position in viewBox units. */
	y: number;
}

/** One value mark: a line point or a bar. */
export interface ChartPoint {
	label: string;
	value: number;
	/** Value as short text, such as `1.2k`. */
	text: string;
	/** Center X. */
	x: number;
	/** Y of the value. */
	y: number;
	/** Bar left edge. 0 for a line point. */
	bx: number;
	/** Bar width. 0 for a line point. */
	bw: number;
	/** Bar height. 0 for a line point. */
	bh: number;
}

/** One drawn series. */
export interface ChartSeriesLayout {
	name: string;
	theme: string;
	/** Line path. Empty for bars. */
	path: string;
	points: ChartPoint[];
}

/** Everything the template draws. */
export interface ChartLayout {
	width: number;
	height: number;
	plot: { x: number; y: number; w: number; h: number };
	max: number;
	ticks: ChartTick[];
	xLabels: { label: string; x: number }[];
	series: ChartSeriesLayout[];
}

export const CHART_WIDTH = 600;
export const CHART_HEIGHT = 240;
export const CHART_TICK_COUNT = 4;
export const CHART_THEMES = ['major', 'minor', 'safe', 'danger', 'tip'];

const PAD = { left: 40, right: 8, top: 12, bottom: 24 };

export const chartMock: ChartUiModel = {
	type: 'line',
	labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
	series: [
		{ name: 'Visits', values: [120, 340, 280, 510, 460, 90, 150] },
		{ name: 'Leads', values: [12, 34, 30, 52, 41, 8, 15] },
	],
};

/** Round to 3 decimals so SVG numbers stay short and stable. */
export function round(value: number): number {
	return Math.round(value * 1000) / 1000;
}

/** Smallest 1, 2, 5 or 10 times a power of ten that is at least `raw`. */
export function niceStep(raw: number): number {
	if (!(raw > 0) || !Number.isFinite(raw)) {
		return 1;
	}
	const unit = Math.pow(10, Math.floor(Math.log10(raw)));
	const f = raw / unit;
	const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
	return round(nice * unit);
}

/** Short number text: `950`, `1.2k`, `3M`, `0.5`. */
export function formatValue(value: number): string {
	const abs = Math.abs(value);
	if (abs >= 1e6) {
		return `${round(value / 1e6)}M`;
	}
	if (abs >= 1e3) {
		return `${round(value / 1e3)}k`;
	}
	return String(round(value));
}

/** Y axis top and tick values from the data max. `override` wins when above 0. */
export function chartTicks(
	dataMax: number,
	override?: number,
	count = CHART_TICK_COUNT,
): { max: number; ticks: number[] } {
	const step =
		override !== undefined && override > 0 ? override / count : niceStep(dataMax / count);
	const ticks: number[] = [];
	for (let i = 0; i <= count; i++) {
		ticks.push(round(step * i));
	}
	return { max: ticks[count], ticks };
}

/** Value to Y. 0 is the plot bottom and `max` is the plot top. Clamped to the plot. */
export function scaleY(value: number, max: number, top: number, height: number): number {
	if (!(max > 0) || !Number.isFinite(value)) {
		return round(top + height);
	}
	const ratio = Math.min(1, Math.max(0, value / max));
	return round(top + height - ratio * height);
}

/** Index to the center X of its band. */
export function bandCenter(index: number, count: number, left: number, width: number): number {
	return round(left + (width / Math.max(1, count)) * (index + 0.5));
}

/** Build the whole drawing from the model. Pure, so SSR and tests share it. */
export function buildChartLayout(model: ChartUiModel): ChartLayout {
	const labels = model.labels || [];
	const count = labels.length;
	const height = model.height && model.height > 0 ? model.height : CHART_HEIGHT;
	const plot = {
		x: PAD.left,
		y: PAD.top,
		w: CHART_WIDTH - PAD.left - PAD.right,
		h: height - PAD.top - PAD.bottom,
	};
	const list = model.series || [];
	const clean = list.map((s) =>
		labels.map((_, i) => {
			const v = s.values?.[i];
			return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
		}),
	);
	const dataMax = Math.max(0, ...clean.flat());
	const { max, ticks } = chartTicks(dataMax, model.max);
	const band = plot.w / Math.max(1, count);
	const isBar = model.type === 'bar';
	const groupW = band * 0.7;
	const barW = list.length ? groupW / list.length : 0;

	const series = list.map((s, si): ChartSeriesLayout => {
		const points = clean[si].map((value, i): ChartPoint => {
			const center = bandCenter(i, count, plot.x, plot.w);
			const y = scaleY(value, max, plot.y, plot.h);
			const bx = isBar ? round(center - groupW / 2 + barW * si) : 0;
			return {
				label: labels[i],
				value,
				text: formatValue(value),
				x: isBar ? round(bx + barW / 2) : center,
				y,
				bx,
				bw: isBar ? round(barW) : 0,
				bh: isBar ? round(plot.y + plot.h - y) : 0,
			};
		});
		return {
			name: s.name,
			theme: s.theme || CHART_THEMES[si % CHART_THEMES.length],
			path: isBar ? '' : points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' '),
			points,
		};
	});

	return {
		width: CHART_WIDTH,
		height,
		plot,
		max,
		ticks: ticks.map((value) => ({
			value,
			label: formatValue(value),
			y: scaleY(value, max, plot.y, plot.h),
		})),
		xLabels: labels.map((label, i) => ({ label, x: bandCenter(i, count, plot.x, plot.w) })),
		series,
	};
}
