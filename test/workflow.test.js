import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { canBack, canGoTo, createNavigator, progressOf, startState } from '../helpers/workflow.ts';

const step = (extra = {}) => ({ title: 'T', comp: 'C', ...extra });

/** a -> b -> (rule on b) c | d -> e */
const BRANCH = {
	id: 'branch',
	version: 1,
	start: 'a',
	steps: {
		a: step({ next: 'b' }),
		b: step({ next: { rule: 'pick', to: { c: 'c', d: 'd' } } }),
		c: step({ next: 'e' }),
		d: step({ next: 'e' }),
		e: step(),
	},
};

const RULES = { pick: (answers) => answers.b };

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

function open(definition = BRANCH, deps = {}) {
	const box = { state: startState(definition, 'run-1'), busy: [] };
	box.nav = createNavigator(definition, {
		get: () => box.state,
		set: (state) => (box.state = state),
		onBusy: (value) => box.busy.push(value),
		rules: RULES,
		...deps,
	});
	return box;
}

async function walk(box, ...values) {
	for (const value of values) await box.nav.next(value);
}

/** b has `extra` fields; a -> b -> c. */
function line(extra = {}) {
	return {
		id: 'line',
		version: 1,
		start: 'a',
		steps: { a: step({ next: 'b' }), b: step({ next: 'c', ...extra }), c: step() },
	};
}

describe('next', () => {
	test('saves the answer and moves on a fixed next', async () => {
		const box = open();
		assert.deepEqual(await box.nav.next('x'), { status: 'moved' });
		assert.equal(box.state.step, 'b');
		assert.deepEqual(box.state.path, ['a', 'b']);
		assert.deepEqual(box.state.answers, { a: 'x' });
		assert.deepEqual(box.busy, [true, false]);
	});

	test('a rule picks the branch, `else` catches an unknown key', async () => {
		const box = open();
		await walk(box, 1, 'd');
		assert.equal(box.state.step, 'd');

		const other = structuredClone(BRANCH);
		other.steps.b.next.else = 'c';
		const fallback = open(other);
		await walk(fallback, 1, 'toString');
		assert.equal(fallback.state.step, 'c');
	});

	test('unknown key without `else`, or a failing rule: stay, keep the answer, retry', async () => {
		const box = open();
		await walk(box, 1);
		assert.equal((await box.nav.next('zzz')).status, 'error');
		assert.equal(box.state.step, 'b');
		assert.equal(box.state.answers.b, 'zzz');
		assert.equal((await box.nav.next('c')).status, 'moved');

		let fail = true;
		const flaky = open(BRANCH, {
			rules: {
				pick: async () => {
					if (fail) throw new Error('network');
					return 'c';
				},
			},
		});
		await walk(flaky, 1);
		assert.equal((await flaky.nav.next('c')).error.message, 'network');
		assert.equal(flaky.state.step, 'b');
		fail = false;
		await flaky.nav.next('c');
		assert.equal(flaky.state.step, 'c');
	});

	test('ignored while busy: a double click moves once and sends once', async () => {
		const gate = deferred();
		let sent = 0;
		const box = open(line({ submit: 'send' }), {
			submits: { send: () => (sent++, gate.promise) },
		});
		await walk(box, 1);
		const first = box.nav.next(2);
		assert.deepEqual(await box.nav.next(2), { status: 'ignored' });
		gate.resolve();
		await first;
		assert.equal(sent, 1);
		assert.equal(box.state.step, 'c');
	});

	test('confirm: asked first, cancel stays and saves nothing', async () => {
		let yes = false;
		const asked = [];
		const box = open(line({ confirm: 'Sure?' }), {
			confirm: (text) => (asked.push(text), yes),
		});
		await walk(box, 1);
		assert.deepEqual(await box.nav.next(2), { status: 'cancelled' });
		assert.equal(box.state.step, 'b');
		assert.equal('b' in box.state.answers, false);
		yes = true;
		await box.nav.next(2);
		assert.equal(box.state.step, 'c');
		assert.deepEqual(asked, ['Sure?', 'Sure?']);
	});

	test('a changed answer deletes `resets`; the same or first answer does not', async () => {
		const definition = line();
		definition.steps.a.resets = ['b'];
		const box = open(definition);
		box.state = { ...box.state, answers: { b: 'old' } };
		await walk(box, { n: 1 });
		assert.equal(box.state.answers.b, 'old');
		box.nav.back();
		await walk(box, { n: 1 });
		assert.equal(box.state.answers.b, 'old');
		box.nav.back();
		await walk(box, { n: 2 });
		assert.equal('b' in box.state.answers, false);
	});

	test('same target as the next path entry keeps the later path and answers', async () => {
		const box = open();
		await walk(box, 1, 'c', 3);
		box.nav.back();
		box.nav.back();
		box.nav.back();
		await walk(box, 'typo fixed');
		assert.deepEqual(box.state.path, ['a', 'b', 'c', 'e']);
		assert.deepEqual(box.state.answers, { a: 'typo fixed', b: 'c', c: 3 });
	});

	test('a changed branch cuts the path and drops the old answers', async () => {
		const box = open();
		await walk(box, 1, 'c', 3);
		box.nav.back();
		box.nav.back();
		await walk(box, 'd');
		assert.equal(box.state.step, 'd');
		assert.deepEqual(box.state.path, ['a', 'b', 'd']);
		assert.deepEqual(box.state.answers, { a: 1, b: 'd' });
	});

	test('a loop moves back with no duplicate entry, but not before the lock', async () => {
		const definition = line({ next: { rule: 'again', to: { yes: 'a', no: 'c' } } });
		const rules = { again: (answers) => answers.b };
		const box = open(definition, { rules });
		await walk(box, 1, 'yes');
		assert.equal(box.state.step, 'a');
		assert.deepEqual(box.state.path, ['a', 'b']);
		assert.deepEqual(box.state.answers, { a: 1, b: 'yes' });

		const locked = open(definition, { rules });
		await walk(locked, 1);
		locked.state = { ...locked.state, lock: 1 };
		assert.equal((await locked.nav.next('yes')).status, 'error');
		assert.equal(locked.state.step, 'b');
	});
});

describe('submit', () => {
	test('gets runId and step, then locks Back', async () => {
		const calls = [];
		const box = open(line({ submit: 'send' }), {
			submits: { send: (input) => calls.push(input) },
		});
		await walk(box, 1, 2);
		assert.deepEqual(calls, [{ runId: 'run-1', step: 'b', answers: { a: 1, b: 2 } }]);
		assert.equal(box.state.lock, 2);
		assert.equal(box.nav.back(), false);
		assert.equal(box.nav.goTo('a'), false);
	});

	test('failure stays, keeps the answer and does not lock', async () => {
		const box = open(line({ submit: 'send' }), {
			submits: { send: () => Promise.reject(new Error('down')) },
		});
		await walk(box, 1);
		assert.equal((await box.nav.next(2)).error.message, 'down');
		assert.equal(box.state.step, 'b');
		assert.equal(box.state.answers.b, 2);
		assert.equal(box.state.lock, 0);
		assert.equal(box.nav.back(), true);
	});

	test('Back is blocked while it runs', async () => {
		const gate = deferred();
		const box = open(line({ submit: 'send' }), { submits: { send: () => gate.promise } });
		await walk(box, 1);
		const running = box.nav.next(2);
		assert.equal(box.nav.back(), false);
		assert.equal(box.nav.goTo('a'), false);
		gate.resolve();
		await running;
		assert.equal(box.state.step, 'c');
	});

	test('a sent last step is never sent again', async () => {
		let sent = 0;
		const definition = line();
		definition.steps.c.submit = 'send';
		const box = open(definition, { submits: { send: () => sent++ } });
		await walk(box, 1, 2);
		assert.deepEqual(await box.nav.next(3), { status: 'done' });
		await box.nav.next(3);
		assert.equal(sent, 1);
		assert.equal(box.state.done, true);
		assert.equal(box.nav.back(), false);
	});
});

describe('back, progress click, start over', () => {
	test('Back keeps path and answers, stops at the first step', async () => {
		const box = open();
		assert.equal(box.nav.back(), false);
		await walk(box, 1, 'c');
		assert.equal(box.nav.back(), true);
		assert.equal(box.state.step, 'b');
		assert.deepEqual(box.state.path, ['a', 'b', 'c']);
		assert.deepEqual(box.state.answers, { a: 1, b: 'c' });
	});

	test('`back: false` blocks Back', async () => {
		const definition = line({ back: false });
		const box = open(definition);
		await walk(box, 1);
		assert.equal(canBack(definition, box.state), false);
		assert.equal(box.nav.back(), false);
	});

	test('progress click goes to earlier steps only, never forward', async () => {
		const box = open();
		await walk(box, 1, 'c');
		assert.equal(canGoTo(box.state, 'c'), false);
		assert.equal(box.nav.goTo('d'), false);
		assert.equal(box.nav.goTo('a'), true);
		assert.equal(box.nav.goTo('c'), false);
		assert.equal(box.state.step, 'a');
	});

	test('Back cancels a slow Next and its late result is ignored', async () => {
		const gates = [];
		const box = open(BRANCH, {
			rules: { pick: () => (gates.push(deferred()), gates.at(-1).promise) },
		});
		await walk(box, 1);
		const slow = box.nav.next('c');
		assert.equal(box.nav.back(), true);
		assert.equal(box.busy.at(-1), false);
		await box.nav.next(1);
		const fresh = box.nav.next('d');
		gates[0].resolve('c');
		assert.deepEqual(await slow, { status: 'cancelled' });
		assert.equal(box.busy.at(-1), true);
		gates[1].resolve('d');
		await fresh;
		assert.equal(box.state.step, 'd');
	});

	test('start over gives a fresh state with the new runId', async () => {
		const box = open();
		await walk(box, 1, 'c');
		box.nav.reset('run-2');
		assert.deepEqual(box.state, startState(BRANCH, 'run-2'));
	});
});

describe('skip', () => {
	test('an optional step is left without an answer and sends nothing', async () => {
		let sent = 0;
		const box = open(line({ optional: true, submit: 'send', confirm: 'Send?' }), {
			submits: { send: () => sent++ },
		});
		assert.deepEqual(await box.nav.skip(), { status: 'ignored' });
		await walk(box, 1);
		box.state = { ...box.state, answers: { a: 1, b: 'typed before' } };
		assert.deepEqual(await box.nav.skip(), { status: 'moved' });
		assert.equal('b' in box.state.answers, false);
		assert.equal(sent, 0);
		assert.equal(box.state.lock, 0);
	});
});

describe('progress', () => {
	test('total is unknown while a rule is ahead', async () => {
		const box = open();
		const first = progressOf(BRANCH, box.state);
		assert.equal(first.current, 1);
		assert.equal(first.total, undefined);
		assert.deepEqual(
			first.steps.map((item) => [item.id, item.state]),
			[
				['a', 'active'],
				['b', undefined],
			],
		);
		await walk(box, 1, 'd');
		const later = progressOf(BRANCH, box.state);
		assert.equal(later.current, 3);
		assert.equal(later.total, 4);
		assert.deepEqual(
			later.steps.map((item) => item.id),
			['a', 'b', 'd', 'e'],
		);
	});

	test('marks done, locked and the finished last step', async () => {
		const box = open(line());
		await walk(box, 1, 2, 3);
		box.state = { ...box.state, lock: 1 };
		const { steps } = progressOf(line(), box.state);
		assert.deepEqual(
			steps.map((item) => [item.state, item.locked]),
			[
				['done', true],
				['done', undefined],
				['done', undefined],
			],
		);
	});
});
