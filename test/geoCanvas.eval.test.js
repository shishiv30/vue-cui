import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runEval, compareRuns, splitOf, BASELINE } from '../scripts/geo-eval.mjs';

// Regression guard: the parser must not score worse than test/fixtures/geo-eval-baseline.json.
// Refresh after an intended gain: npm run eval:geo -- --write-baseline. Latency is not asserted.
test('geo eval does not drop below the baseline', async () => {
	const base = JSON.parse(readFileSync(BASELINE, 'utf8'));
	const run = await runEval();
	assert.deepEqual(compareRuns(run, base), []);
});

test('compareRuns flags a drop beyond the margin only', () => {
	const mk = (exact) => ({
		exact,
		place: { rightRate: 1 },
		falsePositiveRate: 0,
		fields: {},
	});
	const base = { all: mk(1), tune: mk(1), holdout: mk(1) };
	assert.equal(compareRuns({ all: mk(0.998), tune: mk(1), holdout: mk(1) }, base).length, 0);
	assert.equal(compareRuns({ all: mk(0.9), tune: mk(1), holdout: mk(1) }, base).length, 1);
});

test('the tune / holdout split is stable', () => {
	assert.equal(splitOf('austin under 500k'), splitOf('austin under 500k'));
	assert.ok(['tune', 'holdout'].includes(splitOf('x')));
});
