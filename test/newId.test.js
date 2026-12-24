import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newId } from '../client/src/utils/newId.ts';

test('newId passes the run id and lead key checks of the server', () => {
	for (let i = 0; i < 100; i++) assert.match(newId(), /^[\w-]{8,64}$/);
	assert.notEqual(newId(), newId());
});
