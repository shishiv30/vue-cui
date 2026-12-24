/**
 * The SOA lives in `server/soa/` only (docs/integration/soa/design.md, "Boundary check"):
 * no upstream word, host or key outside it, one public entry, and no import back into the app.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..');
const SOA = 'server/soa/';
const DIRS = ['server', 'helpers', 'client/src', 'data', 'scripts', 'poi-service'];
const CODE = /\.(ts|js|mjs|vue)$/;

const walk = (dir) =>
	readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
		const file = `${dir}/${entry.name}`;
		if (entry.name === 'node_modules') return [];
		if (entry.isDirectory()) return walk(file);
		return CODE.test(file) ? [file] : [];
	});
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

const all = DIRS.flatMap(walk);
const inside = all.filter((file) => file.startsWith(SOA));
const outside = all.filter((file) => !file.startsWith(SOA));

/* ---------- words ---------- */

const matches = (files, pattern) =>
	files.flatMap((file) => [...read(file).matchAll(pattern)].map((match) => match[1]));

/** Read from the folder, so a new setting or path is covered without touching this file. */
const ENV_NAMES = matches([`${SOA}config.ts`], /(?:process\.env\.|envUrl\(')([A-Z_]+)/g).filter(
	(name) => name !== 'NODE_ENV',
);
const PATHS = matches(
	inside.filter((file) => file.endsWith('api.ts')),
	/['`](\/[a-zA-Z0-9-]{4,}(?:\/[a-zA-Z-]{4,})?)/g,
);
const ENUMS = matches([`${SOA}listing/enums.ts`], /'([A-Z]+_[A-Z_]+)'/g);
/** Field names and values only an upstream uses. */
const FIELDS = [
	'X-MData-Key',
	'INACTIVE',
	'PRICEPERSQFT',
	'searchPropertyStatus',
	'sortColumn',
	'maxCountPerPage',
	'hasPhoto',
	'isNewConstruction',
	'isOpenHousesOnly',
	'mlsPublicRecordAssociation',
	'currentOpenHouses',
	'onMarketDateTime',
	'publicRemarks',
	'bathroomsTotal',
	'dailyNeighborhoodStatisticsList',
	'dailyZipcodeStatisticsList',
	'dailyCityStatisticsList',
	'dailyCountyStatisticsList',
	'allTypeMedianListPrice',
	'geo_city_id',
	'geo_county_id',
	'geo_nbhd_id',
];
/** Internal network hosts. */
const HOSTS = /[\w.-]+(?:\.infra\.|-lb\.dmz|\.svc\.cluster)[\w.-]*/;

const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORDS = [...new Set([...ENV_NAMES, ...PATHS, ...ENUMS, ...FIELDS])];
const WORD = new RegExp(`(?<![\\w])(?:${WORDS.map(escape).join('|')})(?![\\w])`, 'g');

export const upstreamWords = (text) => [
	...new Set([...(text.match(WORD) ?? []), ...(text.match(HOSTS) ?? [])]),
];

/**
 * Files that may name the upstream, each with the words and why. Keep it short: a new entry
 * means the app knows the SOA, so move the code into `server/soa/` instead.
 */
const ENV_IN_TEXT = 'offline script: the name is in help or error text; values come from config';
const ID_COLUMNS = 'frozen vendor id columns of the local geo CSVs (moving them is a data change)';
const ID_WORDS = ['geo_city_id', 'geo_county_id', 'geo_nbhd_id'];
const ALLOWED = {
	'server/routes/api.soa.property.ts': {
		words: [
			'PROPERTY_API_DOMAIN',
			'/mlsPublicRecordAssociations',
			'/properties',
			'/listings/nearbysearch',
			'/listings/nearbysoldsearch',
			'maxCountPerPage',
			'SINGLE_FAMILY_HOUSE',
			'hasPhoto',
		],
		why: 'public passthrough: its API docs describe the upstream contract it exposes',
	},
	'scripts/soa-fixtures.mjs': {
		words: [
			'bathroomsTotal',
			'onMarketDateTime',
			'publicRemarks',
			'mlsPublicRecordAssociation',
			'currentOpenHouses',
			'allTypeMedianListPrice',
		],
		why: 'records raw upstream answers, so it names the fields it keeps and masks',
	},
	'scripts/soa-reverse-proxy.js': {
		words: ['PROPERTY_API_DOMAIN', 'USER_API_DOMAIN'],
		why: ENV_IN_TEXT,
	},
	'scripts/boundaries/check.mjs': { words: ['GEO_BOUNDARY_DOMAIN'], why: ENV_IN_TEXT },
	'scripts/boundaries/crawl-upstream.mjs': { words: ['GEO_BOUNDARY_DOMAIN'], why: ENV_IN_TEXT },
	'data/index.js': { words: ID_WORDS, why: ID_COLUMNS },
	'helpers/geoSync.ts': { words: ID_WORDS, why: ID_COLUMNS },
	'helpers/listing.ts': {
		words: ['SINGLE_FAMILY_HOUSE', 'MULTI_FAMILY'],
		why: 'values of `Listing.listingType`: our type, today equal to the upstream values',
	},
	'helpers/types/listing.ts': {
		words: ['SINGLE_FAMILY_HOUSE', 'MULTI_FAMILY'],
		why: 'values of `Listing.listingType`: our type, today equal to the upstream values',
	},
	'client/src/components/geoCanvas/scene.ts': {
		words: ['/tokens'],
		why: "imports the local file './tokens', not an upstream path",
	},
	'helpers/geoCanvas/extract.ts': {
		words: ['MULTI_FAMILY'],
		why: 'a local constant name, not the upstream enum',
	},
};

/* ---------- imports ---------- */

const imports = (file) =>
	[...read(file).matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"](\.[^'"]*)['"]/g)].map(
		(match) => path.posix.join(path.posix.dirname(file), match[1]).replace(/\.(ts|js)$/, ''),
	);

/** App code uses the one entry; offline scripts may also read hosts from the SOA config. */
export const mayImport = (file, target) =>
	!target.startsWith(SOA) ||
	target === `${SOA}index` ||
	(file.startsWith('scripts/') && target === `${SOA}config`);

/** Single files a script needs beside the entry and the config. */
const ALLOWED_IMPORTS = {
	// the fixture recorder parses answers exactly as the client does
	'scripts/soa-fixtures.mjs': [`${SOA}client`],
};

describe('SOA boundary', () => {
	test('the word lists are read from the folder', () => {
		assert.ok(ENV_NAMES.includes('PROPERTY_API_DOMAIN') && ENV_NAMES.includes('SOA_API_KEY'));
		assert.ok(PATHS.length > 0 && ENUMS.length > 0);
	});

	test('a planted word or import is found', () => {
		assert.deepEqual(upstreamWords(`const s = "${ENUMS[0]}"; // ${PATHS[0]}`), [
			ENUMS[0],
			PATHS[0],
		]);
		assert.equal(mayImport('server/controllers/x.ts', `${SOA}listing/map`), false);
		assert.equal(mayImport('helpers/x.ts', `${SOA}config`), false);
	});

	test('no upstream word, host or key outside server/soa', () => {
		const found = outside.flatMap((file) =>
			upstreamWords(read(file))
				.filter((word) => !ALLOWED[file]?.words.includes(word))
				.map((word) => `${file}: ${word}`),
		);
		assert.deepEqual(found, []);
	});

	test('outside code imports only server/soa/index', () => {
		const found = outside.flatMap((file) =>
			imports(file)
				.filter((target) => !mayImport(file, target))
				.filter((target) => !ALLOWED_IMPORTS[file]?.includes(target))
				.map((target) => `${file}: ${target}`),
		);
		assert.deepEqual(found, []);
	});

	test('server/soa imports only itself, helpers, server/utils and packages', () => {
		const found = inside.flatMap((file) =>
			imports(file)
				.filter((target) => !/^(server\/soa|server\/utils|helpers)\//.test(target))
				.map((target) => `${file}: ${target}`),
		);
		assert.deepEqual(found, []);
	});

	test('helpers never import the server', () => {
		const found = outside
			.filter((file) => file.startsWith('helpers/'))
			.flatMap((file) =>
				imports(file)
					.filter((target) => target.startsWith('server/'))
					.map((target) => `${file}: ${target}`),
			);
		assert.deepEqual(found, []);
	});

	test('every allow-list entry is still needed', () => {
		for (const [file, { words, why }] of Object.entries(ALLOWED)) {
			assert.ok(why, `${file}: no reason`);
			const present = upstreamWords(read(file));
			assert.deepEqual(
				words.filter((word) => !present.includes(word)),
				[],
				`${file}: drop these from the allow-list`,
			);
		}
	});
});
