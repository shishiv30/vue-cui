/** Every env name the server reads is listed in the matching `.env.example`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OPTIONAL_SETTINGS, searchEmptySettings } from '../server/utils/optionalSettings.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(root + file, 'utf8');
/** `NAME=`, or `# NAME=` for a name that must not be copied empty. */
const listed = (file) =>
	new Set([...read(file).matchAll(/^(?:# )?([A-Z][A-Z0-9_]*)=(.*)$/gm)].map((m) => m[1]));
const READ = /process\.env(?:\.|\[['"])([A-Z][A-Z0-9_]*)|envUrl\('([A-Z0-9_]+)'\)/g;

function usedNames(soa) {
	return readdirSync(`${root}server`, { recursive: true })
		.filter((file) => /\.[jt]s$/.test(file) && file.startsWith('soa/') === soa)
		.flatMap((file) => [...read(`server/${file}`).matchAll(READ)].map((m) => m[1] || m[2]));
}

const ROOT = listed('.env.example');
const SOA = listed('server/soa/.env.example');

test('root .env.example lists every name read in server/', () => {
	assert.deepEqual(
		usedNames(false).filter((name) => !ROOT.has(name)),
		[],
	);
});

test('server/soa/.env.example lists every name read in server/soa/', () => {
	// NODE_ENV picks the file, so it belongs to the root list.
	assert.deepEqual(
		usedNames(true).filter((name) => name !== 'NODE_ENV' && !SOA.has(name)),
		[],
	);
});

test('the example files hold no values', () => {
	for (const file of ['.env.example', 'server/soa/.env.example']) {
		assert.deepEqual(read(file).match(/^(?:# )?[A-Z0-9_]+=.+$/gm), null, file);
	}
});

test('optional settings: each is listed, and only empty ones are reported', () => {
	assert.deepEqual(
		OPTIONAL_SETTINGS.filter((name) => !ROOT.has(name)),
		[],
	);
	const off = searchEmptySettings({ GA_ID: 'x', SPLIT_API_KEY: '' });
	assert.ok(!off.includes('GA_ID'));
	assert.ok(off.includes('SPLIT_API_KEY'));
});
