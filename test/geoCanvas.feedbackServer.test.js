import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { FeedbackBuffer } from '../server/geoCanvas/feedbackBuffer.ts';
import { attachAdminSocket } from '../server/geoCanvas/adminSocket.ts';
import adminRouter from '../server/routes/api.admin.geoCanvas.ts';
import { applyLabels, toCase } from '../helpers/geoCanvas/feedback.ts';
import { toCases } from '../scripts/feedback-to-cases.mjs';
import { replayRecords } from '../scripts/feedback-replay.mjs';
import { promote } from '../scripts/feedback-promote.mjs';
import { heuristics, verdictOf } from '../scripts/feedback-review.mjs';

const rec = (id, ts = '2026-12-01T10:00:00.000Z', rating = 'good', query = `q${id}`) => ({
	v: 1,
	id: String(id),
	ts,
	rating,
	input: { raw: query, lang: 'auto', query, tagged: false },
	output: { places: [], filters: {}, metrics: [], dims: [] },
});
const lines = async (dir) => {
	const out = [];
	for (const f of (await readdir(dir)).sort())
		out.push(...(await readFile(path.join(dir, f), 'utf8')).split('\n').filter(Boolean));
	return out;
};

test('buffer flushes at flushMax records', async () => {
	const dir = await mkdtemp(path.join(tmpdir(), 'fb-'));
	const b = new FeedbackBuffer({ dir, flushMax: 100 });
	const flushed = [];
	b.on('flushed', (f) => flushed.push(f));
	for (let i = 0; i < 99; i++) await b.add(rec(i));
	assert.equal(b.pending, 99);
	await b.add(rec(99));
	assert.equal(b.pending, 0);
	assert.equal((await lines(dir)).length, 100);
	assert.equal(flushed[0].count, 100);
});

test('buffer flushes on the timer (fake timer)', async () => {
	const dir = await mkdtemp(path.join(tmpdir(), 'fb-'));
	let tick;
	let ms;
	const b = new FeedbackBuffer({
		dir,
		flushMs: 600_000,
		setTimer: (fn, m) => {
			tick = fn;
			ms = m;
			return 1;
		},
		clearTimer: () => {},
	}).start();
	assert.equal(ms, 600_000);
	await b.add(rec(1));
	assert.equal(b.pending, 1);
	await tick();
	assert.equal(b.pending, 0);
	assert.equal((await lines(dir)).length, 1);
});

test('buffer flushes on shutdown and splits by day', async () => {
	const dir = await mkdtemp(path.join(tmpdir(), 'fb-'));
	const b = new FeedbackBuffer({ dir });
	await b.add(rec(1, '2026-12-01T23:59:00.000Z'));
	await b.add(rec(2, '2026-12-02T00:01:00.000Z'));
	await b.flush();
	assert.deepEqual((await readdir(dir)).sort(), ['2026-12-01.jsonl', '2026-12-02.jsonl']);
	assert.equal(b.lastFlush !== null, true);
});

test('applyLabels: latest admin label wins, originals untouched', () => {
	const records = [rec('a', undefined, 'good'), rec('b', undefined, 'bad')];
	const out = applyLabels(records, [
		{ id: 'a', rating: 'bad', ts: '1', by: 'admin' },
		{ id: 'a', rating: 'good', ts: '2', by: 'admin', note: 'ok' },
		{ id: 'b', rating: 'good', ts: '1', by: 'admin' },
		{ id: 'zzz', rating: 'bad', ts: '1', by: 'admin' },
		{ id: 'b', rating: 'meh', ts: '9', by: 'admin' },
	]);
	assert.equal(out[0].rating, 'good');
	assert.equal(out[0].labeledBy, 'admin');
	assert.equal(out[0].labelNote, 'ok');
	assert.equal(out[1].rating, 'good');
	assert.equal(records[1].rating, 'bad');
});

test('applyLabels: note-only keeps rating, resolved sticks and locks the note', () => {
	const [out] = applyLabels(
		[rec('a', undefined, 'bad')],
		[
			{ id: 'a', note: 'parser fixed', ts: '1', by: 'admin' },
			{ id: 'a', resolved: true, ts: '2', by: 'admin' },
			{ id: 'a', note: 'late edit', ts: '3', by: 'admin' },
		],
	);
	assert.equal(out.rating, 'bad');
	assert.equal(out.labeledBy, undefined);
	assert.equal(out.resolved, true);
	assert.equal(out.labelNote, 'parser fixed');
});

test("won't fix: latest wins, resolved beats it, counts and cases skip it", async () => {
	const { kpis } = await import('../helpers/geoCanvas/adminStats.ts');
	const { toCases } = await import('../scripts/feedback-to-cases.mjs');
	const off = { id: 'a', wontfix: true, ts: '1', by: 'admin' };
	const bad = { ...rec('a', undefined, 'bad'), v: 1 };
	const [ignored] = applyLabels([bad], [off]);
	assert.equal(ignored.wontfix, true);
	assert.equal(kpis([ignored]).bad, 0);
	const [reopened] = applyLabels([bad], [off, { ...off, wontfix: false, ts: '2' }]);
	assert.equal(reopened.wontfix, undefined);
	assert.equal(kpis([reopened]).bad, 1);
	const [fixed] = applyLabels([bad], [off, { id: 'a', resolved: true, ts: '2', by: 'admin' }]);
	assert.equal(fixed.wontfix, undefined);
	const line = JSON.stringify({ ...bad, input: { raw: 'buy', query: '' } });
	assert.equal(toCases([line]).bad.length, 1);
	assert.equal(toCases([line], [JSON.stringify(off)]).bad.length, 0);
});

async function listen() {
	const app = express();
	app.use('/api/admin', adminRouter);
	const server = http.createServer(app);
	attachAdminSocket(server, { engine: 't' });
	await new Promise((r) => server.listen(0, r));
	return { server, port: server.address().port };
}
const post = (port, p, body) =>
	fetch(`http://127.0.0.1:${port}${p}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});

test('admin: no ADMIN_TOKEN → 404, bad token → 401, good token → cookie (not the token)', async () => {
	const { server, port } = await listen();
	try {
		delete process.env.ADMIN_TOKEN;
		assert.equal((await post(port, '/api/admin/login', { token: 'x' })).status, 404);
		process.env.ADMIN_TOKEN = 'secret-test-token';
		assert.equal((await post(port, '/api/admin/login', { token: 'nope' })).status, 401);
		const ok = await post(port, '/api/admin/login', { token: 'secret-test-token' });
		assert.equal(ok.status, 204);
		const cookie = ok.headers.get('set-cookie');
		assert.match(cookie, /HttpOnly/i);
		assert.match(cookie, /SameSite=Strict/i);
		assert.ok(!cookie.includes('secret-test-token'));
		const noAuth = await fetch(`http://127.0.0.1:${port}/api/admin/geo-canvas/records`);
		assert.equal(noAuth.status, 401);
	} finally {
		delete process.env.ADMIN_TOKEN;
		server.close();
	}
});

test('admin WS upgrade is rejected without the cookie, accepted with it', async () => {
	const { server, port } = await listen();
	try {
		process.env.ADMIN_TOKEN = 'secret-test-token';
		const url = `ws://127.0.0.1:${port}/ws/admin/geo-canvas`;
		const status = await new Promise((resolve) => {
			const ws = new WebSocket(url);
			ws.on('unexpected-response', (_req, res) => resolve(res.statusCode));
			ws.on('open', () => resolve('open'));
			ws.on('error', () => {});
		});
		assert.equal(status, 401);
		const login = await post(port, '/api/admin/login', { token: 'secret-test-token' });
		const cookie = login.headers.get('set-cookie').split(';')[0];
		const first = await new Promise((resolve, reject) => {
			const ws = new WebSocket(url, { headers: { cookie } });
			ws.on('message', (m) => {
				resolve(JSON.parse(m.toString()).type);
				ws.close();
			});
			ws.on('error', reject);
		});
		assert.equal(first, 'hello');
	} finally {
		delete process.env.ADMIN_TOKEN;
		server.close();
	}
});

test('toCases applies labels and counts votes', () => {
	const a = rec('a', '2026-12-01T00:00:00Z', 'bad', 'Austin');
	const b = rec('b', '2026-12-02T00:00:00Z', 'good', 'austin');
	const c = rec('c', '2026-12-03T00:00:00Z', 'good', 'dallas');
	const labels = [JSON.stringify({ id: 'c', rating: 'bad', ts: '1', by: 'admin' })];
	const { good, bad } = toCases(
		[a, b, c].map((r) => JSON.stringify(r)),
		labels,
	);
	assert.equal(good.length, 1);
	assert.equal(bad[0].input.query, 'dallas');
	assert.equal(bad[0].userRating, 'good');
	assert.equal(good[0].goodVotes, 1);
	assert.equal(good[0].badVotes, 1);
});

test('replay marks same / changed; promote builds cases; review heuristics', async () => {
	const out = (path) => ({
		places: [{ path, live: true, stance: null, span: [0, 1] }],
		filters: {},
		metrics: [],
		dims: [],
	});
	// Fake index-free replay: extractQuery without geo still yields a result to compare.
	const r1 = { ...rec('1', undefined, 'bad', 'homes'), output: out('x/y') };
	const none = {
		searchGeoByText: () => null,
		searchSchoolByName: async () => undefined,
		searchGeoByPoiName: async () => null,
		searchUserGeo: async () => null,
	};
	const [row] = await replayRecords([r1], undefined, none);
	assert.equal(row.status, 'changed');
	assert.equal(
		(await replayRecords([{ ...r1, output: row.now }], undefined, none))[0].status,
		'same',
	);

	const expected = { ...out('tx/austin'), filters: { price: { max: 300000 } }, metrics: ['price'] };
	const reviewed = [
		{ id: '1', query: 'Austin', expected, verdict: 'parser-bug', confidence: 'high' },
		{ id: '2', query: 'dallas', expected, verdict: 'parser-bug', confidence: 'low' },
		{ id: '3', query: 'plano', expected, verdict: 'false-report', confidence: 'high' },
	];
	const { cases, added } = promote([], reviewed, [
		{ ...rec('g', undefined, 'good', 'miami'), output: out('fl/miami') },
	]);
	assert.equal(added, 2);
	assert.deepEqual(cases[0].places, ['tx/austin']);
	assert.deepEqual(cases[0].filter, { price: { max: 300000 } });
	assert.equal(promote(cases, reviewed, []).added, 0);
	assert.equal(toCase('q', expected, 's', '1').stances['tx/austin'], undefined);

	const h = heuristics({ ...r1, goodVotes: 2, badVotes: 1, labeledBy: 'admin' }, row, [
		{ q: 'HOMES', expected: r1.output },
	]);
	assert.equal(h.strong, true);
	assert.equal(h.hints.length, 4);
	assert.equal(verdictOf({ strong: true }, null), 'false-report');
	assert.equal(verdictOf({}, { confidence: 'low' }), 'unclear');
	assert.equal(verdictOf({}, { confidence: 'high', falseReport: false }), 'parser-bug');
	assert.equal(verdictOf({}, { confidence: 'high', falseReport: true }), 'false-report');
});
