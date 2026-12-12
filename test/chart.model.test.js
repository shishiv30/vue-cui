import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
	niceStep,
	chartTicks,
	scaleY,
	bandCenter,
	formatValue,
	buildChartLayout,
} from '../client/src/components/chartModel.ts';
import {
	buildDonutArcs,
	donutPoint,
	donutPath,
	donutTotal,
} from '../client/src/components/donutModel.ts';

describe('chart scale', () => {
	test('niceStep', () => {
		assert.equal(niceStep(0), 1);
		assert.equal(niceStep(3), 5);
		assert.equal(niceStep(127.5), 200);
		assert.equal(niceStep(0.03), 0.05);
	});

	test('ticks from data max', () => {
		assert.deepEqual(chartTicks(510), { max: 800, ticks: [0, 200, 400, 600, 800] });
		assert.deepEqual(chartTicks(400), { max: 400, ticks: [0, 100, 200, 300, 400] });
		assert.deepEqual(chartTicks(0), { max: 4, ticks: [0, 1, 2, 3, 4] });
	});

	test('ticks with max override', () => {
		assert.deepEqual(chartTicks(10, 1000), { max: 1000, ticks: [0, 250, 500, 750, 1000] });
	});

	test('scaleY clamps', () => {
		assert.equal(scaleY(0, 100, 10, 200), 210);
		assert.equal(scaleY(100, 100, 10, 200), 10);
		assert.equal(scaleY(50, 100, 10, 200), 110);
		assert.equal(scaleY(500, 100, 10, 200), 10);
		assert.equal(scaleY(5, 0, 10, 200), 210);
	});

	test('bandCenter', () => {
		assert.equal(bandCenter(0, 4, 40, 400), 90);
		assert.equal(bandCenter(3, 4, 40, 400), 390);
	});

	test('formatValue', () => {
		assert.equal(formatValue(950), '950');
		assert.equal(formatValue(1200), '1.2k');
		assert.equal(formatValue(3000000), '3M');
		assert.equal(formatValue(0.5), '0.5');
	});
});

describe('chart layout', () => {
	const model = {
		type: 'bar',
		labels: ['a', 'b'],
		series: [
			{ name: 'x', values: [100, -5] },
			{ name: 'y', values: [50] },
		],
		height: 224,
	};

	test('bars: two series share a band, bad values draw as 0', () => {
		const l = buildChartLayout(model);
		assert.equal(l.plot.h, 188);
		assert.equal(l.max, 200);
		const [x, y] = l.series;
		assert.equal(x.points[0].bh, 94);
		assert.equal(x.points[1].value, 0);
		assert.equal(x.points[1].bh, 0);
		assert.equal(y.points[0].bh, 47);
		assert.equal(x.points[0].bw, y.points[0].bw);
		assert.ok(y.points[0].bx > x.points[0].bx);
		assert.equal(x.theme, 'major');
		assert.equal(y.theme, 'minor');
		assert.equal(x.path, '');
	});

	test('line: path has one point per label', () => {
		const l = buildChartLayout({ ...model, type: 'line' });
		assert.match(l.series[0].path, /^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/);
		assert.equal(l.series[0].points[0].bw, 0);
	});

	test('empty model does not throw', () => {
		const l = buildChartLayout({ type: 'line', labels: [], series: [] });
		assert.equal(l.series.length, 0);
		assert.equal(l.ticks.length, 5);
	});
});

describe('donut arcs', () => {
	test('shares and angles', () => {
		const arcs = buildDonutArcs({
			segments: [
				{ label: 'a', value: 1 },
				{ label: 'zero', value: 0 },
				{ label: 'b', value: 3, theme: 'safe' },
			],
		});
		assert.equal(arcs.length, 2);
		assert.equal(arcs[0].share, 0.25);
		assert.equal(arcs[0].start, 0);
		assert.equal(arcs[0].sweep, 90);
		assert.equal(arcs[1].start, 90);
		assert.equal(arcs[1].sweep, 270);
		assert.equal(arcs[1].theme, 'safe');
		assert.equal(arcs[0].theme, 'major');
	});

	test('empty or zero total gives no arcs', () => {
		assert.deepEqual(buildDonutArcs({ segments: [] }), []);
		assert.deepEqual(buildDonutArcs({ segments: [{ label: 'a', value: 0 }] }), []);
		assert.equal(donutTotal([{ label: 'a', value: -2 }]), 0);
	});

	test('points: 0 degrees is top, 90 is right', () => {
		assert.deepEqual(donutPoint(48, 0), { x: 50, y: 2 });
		assert.deepEqual(donutPoint(48, 90), { x: 98, y: 50 });
	});

	test('path: large-arc flag and full circle cap', () => {
		assert.match(donutPath(48, 34, 0, 90), /A48 48 0 0 1 98 50/);
		assert.match(donutPath(48, 34, 0, 270), /A48 48 0 1 1 /);
		const full = buildDonutArcs({ segments: [{ label: 'a', value: 5 }] })[0];
		assert.match(full.d, /A48 48 0 1 1 /);
		assert.ok(full.d.endsWith('Z'));
	});
});
