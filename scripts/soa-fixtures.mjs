/**
 * Record SOA fixtures: `npm run fixtures:soa [case ...]` → test/fixtures/soa/<case>.json.
 * Needs the upstream (server/soa/.env.local, VPN); GET and search calls only. Every response is reduced to
 * the fields the mappers read, trimmed to 3 items and made anonymous before the app sees it, so
 * the saved input and output agree. See scripts/lib/soaFixtures.mjs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
	CASES,
	SERVICES,
	STUB_CONFIG,
	describeCall,
	muteConsole,
	runCase,
	stubConfig,
} from './lib/soaFixtures.mjs';

const OUT = path.join(process.cwd(), 'test/fixtures/soa');
const ITEMS = 3;
/** Listings a detail case may try. */
const SEEDS = 10;

/* ---------- anonymise ---------- */

const realIds = new Map(); // fake → real, to call upstream with an id the app read from a fixture
const fakeIds = new Map(); // real → fake
function fakeId(real) {
	if (!real) return real;
	if (!fakeIds.has(real)) {
		const fake = `00000000-0000-4000-8000-${String(fakeIds.size + 1).padStart(12, '0')}`;
		fakeIds.set(real, fake);
		realIds.set(fake, real);
	}
	return fakeIds.get(real);
}

const has = (value) => value !== undefined && value !== null && value !== '';
const pick = (source, keys) =>
	Object.fromEntries(keys.filter((key) => key in source).map((key) => [key, source[key]]));
const fakeAs = (source, fakes) =>
	Object.fromEntries(
		Object.entries(fakes)
			.filter(([key]) => key in source)
			.map(([key, fake]) => [key, has(source[key]) ? fake : source[key]]),
	);
const round = (value) => (has(value) ? Math.round(Number(value) * 100) / 100 : value);

let serial = 0;
function cleanListing(raw) {
	if (!raw || typeof raw !== 'object') return raw;
	const n = ++serial;
	const out = {
		...pick(raw, [
			'bathroomsTotal',
			'bedrooms',
			'listPrice',
			'soldPrice',
			'closePrice',
			'priceChangeAmount',
			'parkingGarageSpace',
			'sqftTotal',
			'lotSizeSqft',
			'yearBuilt',
			'photoCount',
			'closeDate',
			'soldDate',
			'createdAt',
			'listDate',
			'onMarketDateTime',
			'daysOnMarket',
		]),
		...fakeAs(raw, {
			mlsNumber: `MLS${1000 + n}`,
			publicRemarks: `Sample remarks for home ${n}. Three rooms and a yard.`,
			officeListName: 'Sample Realty',
			agentListFullName: 'Sample Agent',
			officeListPhone: '555-010-0100',
			agentLicenses: 'LIC000000',
			listingUrl: `austin-tx/${100 + n}-sample-st-austin-tx-78701/pid_sample${n}/`,
		}),
	};
	if (raw.id) out.id = fakeId(raw.id);
	if (raw.mlsPublicRecordAssociation) {
		out.mlsPublicRecordAssociation = { id: fakeId(raw.mlsPublicRecordAssociation.id) };
	}
	if (raw.address) {
		out.address = {
			...pick(raw.address, ['city', 'county', 'state', 'zipCode', 'zipcode']),
			...fakeAs(raw.address, { addressInfo: `${100 + n} Sample St` }),
		};
		for (const key of ['latitude', 'longitude']) {
			if (key in raw.address) out.address[key] = round(raw.address[key]);
		}
	}
	if (raw.listingStatus) out.listingStatus = pick(raw.listingStatus, ['name', 'displayName']);
	if (raw.listingType) out.listingType = pick(raw.listingType, ['name']);
	if (raw.mls) out.mls = fakeAs(raw.mls, { id: 1, name: 'Sample MLS' });
	if ('rentalDetails' in raw) out.rentalDetails = raw.rentalDetails ? {} : raw.rentalDetails;
	if ('attributesTags' in raw) {
		out.attributesTags = Array.isArray(raw.attributesTags)
			? raw.attributesTags.slice(0, ITEMS).map((_, i) => `Tag ${i + 1}`)
			: null;
	}
	if ('currentOpenHouses' in raw) {
		out.currentOpenHouses = Array.isArray(raw.currentOpenHouses)
			? raw.currentOpenHouses
					.slice(0, ITEMS)
					.map((row) => pick(row, ['startDate', 'startTime', 'endDate', 'endTime']))
			: raw.currentOpenHouses;
	}
	if ('photos' in raw) {
		out.photos = Array.isArray(raw.photos)
			? raw.photos.slice(0, ITEMS).map((_, i) => ({
					url: `https://photos.example.test/p/${n}_${i}.webp`,
				}))
			: raw.photos;
	}
	if ('groupedFeatures' in raw) {
		let groups = raw.groupedFeatures;
		const text = typeof groups === 'string';
		if (text) groups = JSON.parse(groups || 'null');
		if (groups) {
			groups = Object.fromEntries(
				Object.keys(groups)
					.slice(0, ITEMS)
					.map((name, i) => [name, [`Feature ${i + 1}`]]),
			);
		}
		out.groupedFeatures = text && groups ? JSON.stringify(groups) : groups;
	}
	return out;
}

/** Keep the upstream's envelope (`data`, `listings`, …); clean and trim the rows. */
function cleanList(raw, keys, cleanRow) {
	if (Array.isArray(raw)) return raw.slice(0, ITEMS).map(cleanRow);
	if (!raw || typeof raw !== 'object') return raw;
	const out = pick(raw, ['totalCount', 'articleTotalCount']);
	for (const key of keys) {
		if (key in raw) out[key] = cleanList(raw[key], keys, cleanRow);
	}
	return out;
}

const cleanHistory = (row) => ({
	...pick(row, [
		'eventDate',
		'transactionDate',
		'date',
		'closeDate',
		'recordedDate',
		'eventType',
		'type',
		'status',
		'event',
		'price',
	]),
	...fakeAs(row, { description: 'Sample event', remarks: 'Sample event' }),
});

const cleanStat = (row) =>
	pick(row, [
		'monthYear',
		'allTypeMedianListPrice',
		'allTypeMedianDom',
		'allTypeMedianPricePerSqftHouse',
		'allTypeTotalInventory',
	]);

function clean(call, raw) {
	if (call.service === 'boundary') return raw.slice(0, ITEMS);
	if (call.service === 'market') {
		return Object.fromEntries(
			Object.entries(raw)
				.filter(([key]) => key.endsWith('StatisticsList'))
				.map(([key, list]) => [key, list && list.slice(-ITEMS).map(cleanStat)]),
		);
	}
	if (call.path.endsWith('/histories')) {
		const keys = ['data', 'histories', 'list', 'items', 'records'];
		return cleanList(raw, keys, cleanHistory);
	}
	if (call.path.endsWith('/primary-listing')) return cleanListing(raw);
	return cleanList(raw, ['listings', 'data'], cleanListing);
}

/* ---------- record ---------- */

const restoreConsole = muteConsole();
const { default: config } = await import('../server/config.js');
const { default: soaConfig } = await import('../server/soa/config.js');
const realDomains = Object.fromEntries(
	Object.entries(SERVICES).map(([service, key]) => [service, soaConfig[key]]),
);
const stubDomains = Object.fromEntries(
	Object.entries(SERVICES).map(([service, key]) => [service, STUB_CONFIG[key]]),
);
// Real domains and key stay; only what reaches the page output and the local files is stubbed.
stubConfig([config, soaConfig], {
	appHost: STUB_CONFIG.appHost,
	cdnHost: STUB_CONFIG.cdnHost,
	geoBoundaryDir: STUB_CONFIG.geoBoundaryDir,
	soaTimeout: 30000,
	...Object.fromEntries(
		Object.entries(SERVICES)
			.filter(([service]) => !realDomains[service])
			.map(([service, key]) => [key, stubDomains[service]]),
	),
});

const realFetch = global.fetch;
let calls = [];
let failures = [];
global.fetch = async (url, init) => {
	const call = describeCall(url, init, realDomains);
	if (!call) {
		failures.push('call to a host that is not configured');
		throw new Error('unknown host');
	}
	const toReal = (text) =>
		[...realIds].reduce((out, [fake, real]) => out.replaceAll(fake, real), text);
	try {
		const res = await realFetch(toReal(String(url)), {
			...init,
			...(init.body && { body: toReal(init.body) }),
		});
		// "Nothing there" is a real answer (a rental has no history): recorded as its status.
		if (res.status === 404) {
			calls.push({ ...call, status: 404, response: null });
			return new Response('', { status: 404 });
		}
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const { parseSoaText } = await import('../server/soa/client.js');
		const response = clean(call, parseSoaText(await res.text()));
		calls.push({ ...call, response });
		return new Response(JSON.stringify(response));
	} catch (error) {
		const reason = error.cause?.code || (/^HTTP \d+$/.test(error.message) ? error.message : '');
		failures.push(
			`${call.service} ${call.method} ${call.path.replace(/[0-9a-f-]{8,}/g, ':id')}: ${reason || error.name}`,
		);
		throw error;
	}
};

/** Each detail case reads the first Austin listing of its search. */
const DETAIL_SEEDS = {
	detail: {},
	'detail-rental': { propertyStatus: 'rental' },
	'detail-open-house': { openhouse: true },
};

/**
 * The inputs to try for a case, ids read from upstream data: listings for a detail case (some
 * answer 404), and Austin's page boundary key.
 */
async function seed(name, input) {
	if (DETAIL_SEEDS[name]) {
		const { soa } = await import('../server/soa/index.js');
		const found = await soa.listing.searchListingsByGeo(
			{ type: 'city', city: 'austin', state: 'TX' },
			{ ...DETAIL_SEEDS[name], size: SEEDS, index: 1 },
		);
		const ids = (found?.listings ?? []).map((listing) => listing.propertyId);
		if (!ids.length) throw new Error('no seed listing');
		return ids.map((id) => ({ ...input, path: `/property/detail_${id}` }));
	}
	if (name === 'boundary') {
		const result = await runCase(
			{ loader: 'trends', path: '/property/trends/tx/austin', query: {} },
			Date.now(),
		);
		const { getBoundaryKey, getGeoByPath, searchGeoIdsByGeo } = await import('../helpers/geo.js');
		const { getGeoData } = await import('../data/index.js');
		const geo = getGeoByPath('tx/austin');
		const key =
			result?.state?.boundaryKey ??
			getBoundaryKey(searchGeoIdsByGeo(geo, getGeoData())?.geo ?? geo);
		if (!key) throw new Error('no boundary key');
		return [{ ...input, key }];
	}
	return [input];
}

async function record(name, input) {
	calls = [];
	failures = [];
	const now = Date.now();
	const output = await runCase(input, now);
	if (failures.length) throw new Error(failures.join('; '));
	if (!calls.length) throw new Error('no upstream call');
	if (!output) throw new Error('empty output');
	const text = `${JSON.stringify({ now, input, calls, output }, null, '\t')}\n`;
	writeFileSync(path.join(OUT, `${name}.json`), text);
	return `ok   ${name}: ${calls.length} call(s), ${Math.round(text.length / 1024)} KB`;
}

mkdirSync(OUT, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES);
const report = [];
for (const name of names) {
	try {
		let error;
		let line;
		for (const input of await seed(name, CASES[name])) {
			try {
				line = await record(name, input);
				break;
			} catch (e) {
				error = e;
			}
		}
		if (!line) throw error;
		report.push(line);
	} catch (error) {
		report.push(`FAIL ${name}: ${failures.join('; ') || error.message}`);
		process.exitCode = 1;
	}
}
restoreConsole();
console.log(report.join('\n'));
