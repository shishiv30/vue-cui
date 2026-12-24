/** API-01: result codes, the HTTP answer and the upstream mapping. No network. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERROR_STATUS, fail, ok } from '../helpers/types/result.ts';
import { sendResult } from '../server/utils/sendResult.ts';
import { upstreamFailure } from '../server/soa/errors.ts';
import { runWithSoaLogs } from '../server/utils/requestLog.ts';

/** Status and body that `sendResult` writes, and the log lines. */
function answer(t, result) {
	const lines = [];
	t.mock.method(console, 'log', (line) => lines.push(line));
	const out = { lines };
	const res = {
		status(status) {
			out.status = status;
			return res;
		},
		json(body) {
			out.body = body;
		},
	};
	runWithSoaLogs(() => sendResult(res, result));
	t.mock.restoreAll();
	return out;
}

test('the code table matches the docs', () => {
	assert.deepEqual(ERROR_STATUS, {
		invalid_input: 400,
		code_wrong: 400,
		code_expired: 400,
		wrong_login: 401,
		login_required: 401,
		not_allowed: 403,
		not_activated: 403,
		not_found: 404,
		already_exists: 409,
		use_google: 409,
		conflict: 409,
		too_many: 429,
		server_error: 500,
		unavailable: 503,
	});
});

test('every code answers with its status, code and the log requestId', (t) => {
	for (const [code, status] of Object.entries(ERROR_STATUS)) {
		const out = answer(t, fail(code));
		assert.equal(out.status, status, code);
		const { requestId } = JSON.parse(out.lines[0]);
		assert.match(requestId, /^[0-9a-f-]{36}$/);
		assert.deepEqual(out.body, { error: { code, requestId } });
	}
});

test('fields are sent only for invalid_input', (t) => {
	const fields = { email: 'invalid' };
	assert.deepEqual(answer(t, fail('invalid_input', fields)).body.error.fields, fields);
	assert.equal('fields' in answer(t, fail('wrong_login', fields)).body.error, false);
});

test('success is the data itself; nothing to say is { ok: true }', (t) => {
	const user = { user: { firstName: 'Ann' } };
	assert.deepEqual(answer(t, ok(user)).body, user);
	assert.deepEqual(answer(t, ok(undefined)).body, { ok: true });
	assert.equal(answer(t, ok(undefined)).status, 200);
});

test('upstream statuses map to codes; unknown is unavailable and logged', (t) => {
	const lines = [];
	t.mock.method(console, 'log', (line) => lines.push(JSON.parse(line).step));
	const code = (...args) => upstreamFailure(...args).error.code;
	assert.equal(code(404), 'not_found');
	assert.equal(code(429), 'too_many');
	assert.equal(code(401, { 401: 'wrong_login' }), 'wrong_login');
	assert.deepEqual(lines, []);
	assert.equal(code(401), 'unavailable');
	assert.equal(code(500), 'unavailable');
	assert.equal(code(undefined), 'unavailable');
	assert.deepEqual(lines, [
		'soa.unmappedStatus.401',
		'soa.unmappedStatus.500',
		'soa.unmappedStatus.none',
	]);
});
