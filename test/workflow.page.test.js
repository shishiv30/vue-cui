/** WF-04, WF-05, WF-09: engine additions, save queue, restore, page route and first paint. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createNavigator, replayState, startState, UnknownOutcome } from '../helpers/workflow.ts';
import { fail, ok } from '../helpers/types/result.ts';
import { useWorkflow } from '../client/src/pages/useWorkflow.ts';
import { createMockSubmit } from '../client/src/pages/workflows/mockSubmit.ts';
import { loadWorkflowPageState } from '../server/utils/propertyPageState.ts';
import { workflowStore } from '../server/utils/workflowStore.ts';
import config from '../server/config.ts';

const definition = {
	id: 'demo',
	version: 1,
	start: 'a',
	steps: {
		a: { title: 'A', comp: 'X', next: { rule: 'pick', to: { b: 'b', c: 'c' } } },
		b: { title: 'B', comp: 'X', next: 'd' },
		c: { title: 'C', comp: 'X', next: 'd' },
		d: { title: 'D', comp: 'X', submit: 'send', next: 'e' },
		e: { title: 'E', comp: 'X' },
	},
};
const rules = { pick: (answers) => answers.a };
const at = (over) => ({ ...startState(definition, 'run-1'), ...over });

function navigator(state, submits = {}) {
	const box = { state };
	const nav = createNavigator(definition, {
		get: () => box.state,
		set: (next) => (box.state = next),
		rules,
		submits,
	});
	return { box, nav };
}

/** An api that keeps one state, like the server. */
function fakeApi(stored = null) {
	const api = {
		stored,
		saves: [],
		clears: 0,
		flying: 0,
		peak: 0,
		hold: null,
		get: async () => ok({ state: api.stored }),
		async save(_id, state) {
			api.peak = Math.max(api.peak, ++api.flying);
			await api.hold;
			api.flying--;
			api.saves.push(state);
			if (state.revision !== (api.stored?.revision ?? 0)) return fail('conflict');
			api.stored = { ...state, revision: state.revision + 1 };
			return ok({ revision: api.stored.revision });
		},
		async clear() {
			api.clears++;
			api.stored = null;
			return ok();
		},
	};
	return api;
}

function fakeUrl() {
	const log = [];
	const add = (kind) => (step) => log.push(`${kind}:${step}`);
	return { log, push: add('push'), replace: add('replace'), back: add('back') };
}

describe('engine additions', () => {
	test('forward goes only to a confirmed step ahead', async () => {
		const { box, nav } = navigator(at({}));
		await nav.next('b');
		await nav.next('x');
		assert.equal(nav.back(), true);
		assert.equal(nav.forward('c'), false);
		assert.equal(nav.forward('e'), false);
		assert.equal(nav.forward('d'), true);
		assert.equal(box.state.step, 'd');
	});

	test('forward is refused after a changed answer that did not move', async () => {
		const state = at({ path: ['a', 'b'], step: 'a', answers: { a: 'b' } });
		const { box, nav } = navigator(state);
		assert.equal((await nav.next('zz')).status, 'error');
		assert.equal(box.state.step, 'a');
		assert.equal(nav.forward('b'), false);
		await nav.next('c');
		assert.deepEqual(box.state.path, ['a', 'c']);
	});

	test('an unknown outcome is resent only with `again`', async () => {
		const send = createMockSubmit(0);
		const state = at({ path: ['a', 'b', 'd'], step: 'd' });
		const { box, nav } = navigator(state, { send });
		for (let i = 0; i < 2; i++) {
			const result = await nav.next({ timeout: true });
			assert.ok(result.error instanceof UnknownOutcome);
			assert.equal(box.state.lock, 0);
		}
		assert.equal((await nav.next({ timeout: true }, { again: true })).status, 'moved');
		assert.equal(box.state.lock, 3);
	});

	const old = { version: 0, path: ['a', 'b', 'd'], step: 'd', answers: { a: 'b', b: 1 } };

	test('another version: replays to the first unanswered step', async () => {
		const state = await replayState(definition, at(old), rules);
		assert.equal(state.version, 1);
		assert.equal(state.step, 'd');
		const changed = await replayState(definition, at({ ...old, answers: { a: 'c', b: 1 } }), rules);
		assert.deepEqual([changed.path, changed.step, changed.answers], [['a', 'c'], 'c', { a: 'c' }]);
		const gone = await replayState(definition, at({ ...old, answers: { a: 'zz' } }), rules);
		assert.equal(gone.step, 'a');
	});

	test('another version after a send: kept when it can be shown, else null', async () => {
		const sent = { ...old, path: ['a', 'b', 'd', 'e'], step: 'e', lock: 3 };
		assert.equal((await replayState(definition, at(sent), rules)).step, 'e');
		const lost = { ...sent, path: ['a', 'old', 'd', 'e'] };
		assert.equal(await replayState(definition, at(lost), rules), null);
	});
});

describe('useWorkflow', () => {
	const make = (options) => {
		const url = fakeUrl();
		const wf = useWorkflow(definition, { rules, submits: { send() {} } }, { url, ...options });
		return { wf, url };
	};

	test('one save in flight; the newest state wins', async () => {
		const api = fakeApi();
		let release;
		api.hold = new Promise((resolve) => (release = resolve));
		const { wf, url } = make({ saved: null, api });
		await wf.next('b');
		await wf.next(1);
		wf.back();
		release();
		await wf.saved();
		assert.equal(api.peak, 1);
		assert.equal(api.saves.length, 2);
		assert.equal(api.stored.step, 'b');
		assert.equal(wf.state.value.revision, 2);
		assert.deepEqual(url.log, ['push:b', 'push:d', 'back:b']);
	});

	test('conflict: the newest state is loaded and said so', async () => {
		const other = at({ path: ['a', 'c'], step: 'c', answers: { a: 'c' }, revision: 5 });
		const api = fakeApi(other);
		const { wf, url } = make({ saved: null, api });
		await wf.next('b');
		await wf.saved();
		assert.equal(wf.state.value.step, 'c');
		assert.equal(wf.note.value, 'updated');
		assert.deepEqual(url.log, ['push:b', 'replace:c']);
	});

	test('expired: first step with the note, and saving works again', async () => {
		const saved = at({ path: ['a', 'b'], step: 'b', answers: { a: 'b' }, revision: 3 });
		const api = fakeApi();
		const { wf } = make({ saved, api });
		await wf.next(1);
		await wf.saved();
		assert.equal(wf.state.value.step, 'a');
		assert.equal(wf.note.value, 'expired');
		assert.equal(make({ saved: null, urlStep: 'd', api }).wf.note.value, 'expired');
	});

	test('a failed save: go on, the next save sends it', async () => {
		const api = fakeApi();
		const save = api.save;
		api.save = async () => fail('unavailable');
		const { wf } = make({ saved: null, api });
		await wf.next('b');
		await wf.saved();
		assert.equal(wf.saveFailed.value, true);
		api.save = save;
		await wf.next(1);
		await wf.saved();
		assert.equal(wf.saveFailed.value, false);
		assert.equal(api.stored.step, 'd');
	});

	test('restore: saved step, URL follows, Back and Forward, start over', async () => {
		const saved = at({ path: ['a', 'b', 'd'], step: 'd', answers: { a: 'b', b: 1 }, revision: 2 });
		const api = fakeApi(saved);
		const { wf, url } = make({ saved, api });
		assert.equal(wf.state.value.step, 'd');
		assert.equal(wf.note.value, 'resumed');
		await wf.mount(undefined);
		wf.showStep('b');
		wf.showStep('d');
		wf.showStep('e');
		assert.equal(wf.state.value.step, 'd');
		assert.equal(url.log.at(-1), 'replace:d');
		wf.reset();
		await wf.saved();
		assert.equal(api.clears, 1);
		assert.deepEqual([api.stored.step, api.stored.revision], ['a', 1]);
	});

	test('not loaded yet: loads, and replays another version', async () => {
		const stored = at({
			version: 0,
			path: ['a', 'b'],
			step: 'b',
			answers: { a: 'b' },
			revision: 1,
		});
		const { wf } = make({ api: fakeApi(stored) });
		assert.equal(wf.ready.value, false);
		await wf.mount('a');
		await wf.saved();
		assert.equal(wf.ready.value, true);
		assert.equal(wf.state.value.version, 1);
		assert.equal(wf.state.value.step, 'a');
	});
});

describe('page /workflow/:id', () => {
	const load = (path, sessionID = 'none') => {
		const headers = {};
		const page = loadWorkflowPageState(
			{ path, session: {}, sessionID },
			{ set: (name, value) => (headers[name] = value) },
		);
		return { page, headers };
	};

	test('unknown id is not a page (404)', () => {
		for (const path of ['/workflow/nope', '/workflow/..%2Fx', '/workflow/mini-demo/x']) {
			assert.equal(load(path).page, null, path);
		}
	});

	test('private, no-store and noindex', () => {
		const { page, headers } = load('/workflow/mini-demo');
		assert.equal(headers['Cache-Control'], 'private, no-store');
		assert.match(page.state.robots, /noindex/);
		assert.equal(page.state.workflow.saved, null);
	});

	test('the first paint shows the saved step; registries match the names', async () => {
		config.sessionSecret ||= 'test-only';
		const definitionState = {
			...startState({ id: 'valuation-demo', version: 1, start: 'address' }, 'run-9'),
			step: 'type',
			path: ['address', 'type'],
			answers: { address: { street: '1 Demo St' } },
		};
		assert.equal(workflowStore.save('sid-9', definitionState).ok, true);
		const { page } = load('/workflow/valuation-demo', 'sid-9');
		const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
		try {
			const entry = await vite.ssrLoadModule('/client/src/entry-server.ts');
			const { html } = await entry.render('/workflow/valuation-demo?step=type', page.state);
			assert.match(html, /What kind of home is it\?<\/h1>/);
			assert.match(html, /Welcome back/);
			assert.doesNotMatch(html, /Where is your home\?<\/h1>/);
			for (const id of ['valuation-demo', 'mini-demo']) {
				const base = `/client/src/pages/workflows/${id}`;
				const flow = (await vite.ssrLoadModule(`${base}.ts`)).default;
				const { names } = await vite.ssrLoadModule(`${base}.names.ts`);
				for (const key of ['comps', 'rules', 'submits']) {
					assert.deepEqual(Object.keys(flow[key]).sort(), [...names[key]].sort(), id);
				}
			}
		} finally {
			await vite.close();
		}
	});
});
