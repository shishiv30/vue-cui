/**
 * Request log: one requestId per request on every step, curls kept per request.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addSoaCurl, getSoaLogs, logStep, runWithSoaLogs } from '../server/utils/requestLog.js';

const captureLines = (run) => {
	const realLog = console.log;
	const lines = [];
	console.log = (line) => lines.push(JSON.parse(line));
	try {
		run();
	} finally {
		console.log = realLog;
	}
	return lines;
};

test('logStep: same requestId within a request, with step and detail', () => {
	const [first, second] = captureLines(() =>
		runWithSoaLogs(() => {
			logStep('one', { count: 1 });
			logStep('two', { count: 2 });
		}),
	);
	assert.notEqual(first.requestId, '-');
	assert.equal(second.requestId, first.requestId);
	assert.deepEqual([first.step, first.detail], ['one', { count: 1 }]);
	assert.deepEqual([second.step, second.detail], ['two', { count: 2 }]);
});

test('logStep outside a request: requestId is "-"', () => {
	const [line] = captureLines(() => logStep('none'));
	assert.equal(line.requestId, '-');
});

test('addSoaCurl: curls are kept per request', () => {
	for (const curl of ['curl a', 'curl b']) {
		runWithSoaLogs(() => {
			addSoaCurl(curl);
			assert.deepEqual(getSoaLogs().curls, [curl]);
		});
	}
	addSoaCurl('curl outside');
	assert.deepEqual(getSoaLogs().curls, []);
});
