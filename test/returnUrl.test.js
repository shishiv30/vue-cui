/** `returnUrl` of an activation link: only a path of this site. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getReturnPathByUrl } from '../helpers/url.ts';

const HOST = 'https://homes.test';
const get = (url) => getReturnPathByUrl(url, HOST);

test('our paths, and our own absolute urls as paths', () => {
	for (const path of ['/', '/account', '/property/tx?price=1_2#top']) assert.equal(get(path), path);
	assert.equal(get(`${HOST}/account?a=1`), '/account?a=1');
	assert.equal(get('HTTPS://HOMES.TEST/x'), '/x');
});

test('anything else is ignored', () => {
	for (const url of [
		undefined,
		'',
		'account',
		'//evil.test',
		'/\\evil.test',
		'/a\\b',
		'/%2F%2Fevil.test',
		'/%252F%252Fevil.test',
		'/%5Cevil.test',
		'/%09/evil.test',
		'/\t/evil.test',
		'/a\nb',
		'/..//evil.test',
		'/%zz',
		'javascript:alert(1)',
		' /account',
		'https://evil.test/account',
		'https://homes.test.evil.test/',
		'https://homes.test@evil.test/',
		'http://homes.test/account',
		`${HOST}//evil.test`,
		`/${'a'.repeat(2000)}`,
	]) {
		assert.equal(get(url), null, String(url));
	}
});
