/**
 * Page output is unchanged: replay the recorded upstream responses (test/fixtures/soa, recorded by
 * `npm run fixtures:soa`), run the same loaders and compare. No network, no env files.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
	CASES,
	SERVICES,
	STUB_CONFIG,
	callKey,
	describeCall,
	muteConsole,
	runCase,
	stubConfig,
} from '../scripts/lib/soaFixtures.mjs';

const realFetch = global.fetch;
const domains = Object.fromEntries(
	Object.entries(SERVICES).map(([service, key]) => [service, STUB_CONFIG[key]]),
);
let restoreConfig;

before(async () => {
	const restoreConsole = muteConsole();
	const { default: config } = await import('../server/config.js');
	const { default: soaConfig } = await import('../server/soa/config.js');
	restoreConsole();
	restoreConfig = stubConfig([config, soaConfig], STUB_CONFIG);
});

after(() => {
	global.fetch = realFetch;
	restoreConfig?.();
});

describe('SOA fixtures', () => {
	for (const name of Object.keys(CASES)) {
		const file = new URL(`./fixtures/soa/${name}.json`, import.meta.url);
		const skip = !existsSync(file) && 'not recorded: npm run fixtures:soa';
		test(name, { skip }, async () => {
			const { now, input, calls, output } = JSON.parse(readFileSync(file, 'utf8'));
			const pending = [...calls];
			const unexpected = [];
			global.fetch = async (url, init) => {
				const call = describeCall(url, init, domains);
				const i = call ? pending.findIndex((c) => callKey(c) === callKey(call)) : -1;
				if (i < 0) {
					unexpected.push(call ? callKey(call) : `unknown host: ${url}`);
					throw new Error('unexpected upstream call');
				}
				const [{ status = 200, response }] = pending.splice(i, 1);
				return new Response(status === 200 ? JSON.stringify(response) : '', { status });
			};

			const restoreConsole = muteConsole();
			let actual;
			try {
				actual = await runCase(input, now);
			} finally {
				restoreConsole();
			}

			// fetchFromSoa swallows errors, so unmatched calls are checked here.
			assert.deepEqual(unexpected, [], `unexpected upstream call:\n${unexpected.join('\n')}`);
			assert.deepEqual(pending.map(callKey), [], 'recorded upstream calls were not made');
			assert.deepEqual(actual, output);
		});
	}
});
