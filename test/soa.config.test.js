/**
 * server/soa/config.ts, loaded by plain `node` in a child process. Every name is set in the child
 * env and production mode never overrides, so the developer's env files cannot change the result.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const file = new URL('../server/soa/config.ts', import.meta.url).href;

test('SOA config: trailing slash trimmed, default timeout, a missing host does not throw', () => {
	const run = spawnSync(
		process.execPath,
		[
			'--input-type=module',
			'-e',
			`const { default: c } = await import('${file}'); process.stdout.write(JSON.stringify(c));`,
		],
		{
			encoding: 'utf8',
			env: {
				PATH: process.env.PATH,
				NODE_ENV: 'production',
				SOA_API_KEY: 'test-key',
				SOA_TIMEOUT: '',
				PROPERTY_API_DOMAIN: 'https://property.example.com/',
				USER_API_DOMAIN: 'https://user.example.com',
				MARKETSTATISTICS_API_DOMAIN: 'https://market.example.com',
				GEO_BOUNDARY_DOMAIN: '',
			},
		},
	);
	assert.equal(run.status, 0, run.stderr);
	const config = JSON.parse(run.stdout);
	assert.equal(config.propertyApiDomain, 'https://property.example.com');
	assert.equal(config.soaTimeout, 5000);
	assert.equal(config.geoBoundaryDomain, '');
	assert.match(run.stderr, /not set: GEO_BOUNDARY_DOMAIN\n/);
	assert.doesNotMatch(run.stderr, /test-key|example\.com/);
});
