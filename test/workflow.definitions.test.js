import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { checkDefinition } from '../helpers/workflow.ts';

const folder = new URL('../data/workflows/', import.meta.url);
const files = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.json')) : [];

describe('data/workflows', () => {
	for (const file of files) {
		test(file, async () => {
			const definition = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
			// A file without .vue imports, so node can load it.
			const id = file.slice(0, -'.json'.length);
			const { names } = await import(`../client/src/pages/workflows/${id}.names.ts`);
			assert.equal(definition.id, id);
			assert.deepEqual(checkDefinition(definition, names), []);
		});
	}
});

const NAMES = { comps: ['C'], rules: ['pick'], submits: ['send'] };

function good() {
	return {
		id: 'x',
		version: 1,
		start: 'a',
		steps: {
			a: {
				title: 'A',
				comp: 'C',
				resets: ['b'],
				next: { rule: 'pick', to: { b: 'b' }, else: 'c' },
			},
			b: { title: 'B', comp: 'C', submit: 'send', next: 'c' },
			c: { title: 'C', comp: 'C' },
		},
	};
}

const BROKEN = [
	['missing id', (d) => delete d.id, /"id" is required/],
	['bad version', (d) => (d.version = '1'), /"version"/],
	['missing start', (d) => delete d.start, /"start" is required/],
	['unknown start', (d) => (d.start = 'zz'), /start: unknown step "zz"/],
	['missing steps', (d) => delete d.steps, /"steps" is required/],
	['step not an object', (d) => (d.steps.c = null), /"c": must be an object/],
	['missing title', (d) => delete d.steps.c.title, /"c": "title" is required/],
	['missing comp', (d) => delete d.steps.c.comp, /"c": "comp" is required/],
	['unknown step field', (d) => (d.steps.c.nxt = 'a'), /unknown field "nxt"/],
	['unknown next field', (d) => (d.steps.a.next.els = 'c'), /unknown field "next.els"/],
	['bad next', (d) => (d.steps.b.next = 5), /"next" must be/],
	['unknown next', (d) => (d.steps.b.next = 'zz'), /next: unknown step "zz"/],
	['unknown to', (d) => (d.steps.a.next.to.b = 'zz'), /next.to: unknown step "zz"/],
	['unknown else', (d) => (d.steps.a.next.else = 'toString'), /next.else: unknown step/],
	['unknown resets', (d) => (d.steps.a.resets = ['zz']), /resets: unknown step "zz"/],
	['bad resets', (d) => (d.steps.a.resets = 'b'), /"resets" must be a list/],
	['unreachable', (d) => (d.steps.z = { title: 'Z', comp: 'C' }), /"z": cannot be reached/],
	['no last step', (d) => (d.steps.c.next = 'a'), /no last step/],
	['comp not registered', (d) => (d.steps.c.comp = 'D'), /comp "D" is not registered/],
	['rule not registered', (d) => (d.steps.a.next.rule = 'no'), /rule "no" is not registered/],
	['submit not registered', (d) => (d.steps.b.submit = 'no'), /submit "no" is not registered/],
	['submit in a loop', (d) => (d.steps.c.next = 'b'), /"b": a submit step cannot be in a loop/],
];

describe('checkDefinition', () => {
	test('a good definition has no errors', () => {
		assert.deepEqual(checkDefinition(good(), NAMES), []);
	});

	test('not an object', () => {
		assert.deepEqual(checkDefinition(null, NAMES), ['definition must be an object']);
	});

	for (const [name, breakIt, message] of BROKEN) {
		test(name, () => {
			const definition = good();
			breakIt(definition);
			const errors = checkDefinition(definition, NAMES);
			assert.ok(
				errors.some((error) => message.test(error)),
				errors.join('; '),
			);
		});
	}
});
