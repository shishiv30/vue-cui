/** `GET /api/school/search` and `GET /api/poi/search` answer `{ rows }`; the old paths are gone. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import apiRouter from '../server/routes/api.ts';
import { runWithSoaLogs } from '../server/utils/requestLog.ts';

let server;

before(async () => {
	const app = express();
	app.use((_req, _res, next) => runWithSoaLogs(next));
	app.use('/api', apiRouter);
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

const get = (path) => fetch(`http://localhost:${server.address().port}${path}`);

test('school and poi search answer rows', async () => {
	for (const path of ['/api/school/search?name=elsa+england', '/api/poi/search?name=apple']) {
		const res = await get(path);
		assert.equal(res.status, 200, path);
		assert.ok(Array.isArray((await res.json()).rows), path);
	}
});

test('old find and anchor paths are gone', async () => {
	for (const path of ['/api/school/find?name=elsa+england', '/api/poi/anchor?name=apple']) {
		assert.equal((await get(path)).status, 404, path);
	}
});
