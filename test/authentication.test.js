/** `authentication()`: who passes, and what of the session the handler gets. No network. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authentication } from '../server/middleware/authentication.ts';

const user = { id: 'u1', firstName: 'Ann', email: 'ann@example.test' };

function run(keys, session) {
	const req = { session };
	const out = { req, passed: false };
	const res = {
		status(status) {
			out.status = status;
			return this;
		},
		json(body) {
			out.body = body;
		},
	};
	authentication(keys)(req, res, () => (out.passed = true));
	return out;
}

test('not signed in: 401 login_required', () => {
	for (const session of [undefined, {}]) {
		const out = run(['userId'], session);
		assert.equal(out.passed, false);
		assert.equal(out.status, 401);
		assert.equal(out.body.error.code, 'login_required');
		assert.equal(out.req.auth, undefined);
	}
});

test('default: signed in, no session values', () => {
	const out = run(undefined, { user });
	assert.equal(out.passed, true);
	assert.deepEqual(out.req.auth, {});
});

test('only the listed values are given', () => {
	assert.deepEqual(run(['userId'], { user, favoriteIds: ['p1'] }).req.auth, { userId: 'u1' });
	assert.deepEqual(run(['email', 'favoriteIds'], { user }).req.auth, {
		email: user.email,
		favoriteIds: undefined,
	});
});
