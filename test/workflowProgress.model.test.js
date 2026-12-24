import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	normalizeWorkflowProgress,
	workflowProgressMock,
} from '../client/src/components/workflowProgressModel.ts';

const step = (id, state, extra) => ({ id, title: id, state, ...extra });

test('current step, count and bar with a known total', () => {
	const view = normalizeWorkflowProgress(workflowProgressMock);
	assert.equal(view.current, 2);
	assert.equal(view.total, 4);
	assert.equal(view.bar, 50);
	assert.deepEqual(
		view.items.map((item) => item.current),
		[false, true, false, false],
	);
});

test('unknown or wrong total: no count, no bar', () => {
	for (const total of [undefined, 0, 1, 2.5]) {
		const view = normalizeWorkflowProgress({
			steps: [step('a', 'done'), step('b', 'active')],
			total,
		});
		assert.equal(view.total, undefined);
		assert.equal(view.bar, undefined);
	}
});

test('percent is clamped and marks the list measured', () => {
	const view = normalizeWorkflowProgress({ steps: [step('a', 'active')], percent: 140 });
	assert.equal(view.bar, 100);
	assert.equal(view.measured, true);
});

test('only done, unlocked steps are clickable, and none when read-only', () => {
	const steps = [step('a', 'done', { locked: true }), step('b', 'done'), step('c', 'error')];
	const clickable = (model) => normalizeWorkflowProgress(model).items.map((i) => i.clickable);
	assert.deepEqual(clickable({ steps }), [false, true, false]);
	assert.deepEqual(clickable({ steps, readonly: true }), [false, false, false]);
});

test('current falls back to the failed step, then the last done step', () => {
	const at = (...states) =>
		normalizeWorkflowProgress({ steps: states.map((s, i) => step(`${i}`, s)) }).current;
	assert.equal(at('done', 'error', undefined), 2);
	assert.equal(at('done', 'done'), 2);
	assert.equal(at(undefined, undefined), 1);
	assert.equal(at(), 0);
});
