/**
 * Step 2 of the boundary build: copy neighborhood boundaries (no Census source) from
 * GEO_BOUNDARY_DOMAIN into data-out/boundaries/out/{key}, next to the TIGER files, so the server
 * serves them locally (docs/api/geo-boundary.md).
 *
 * Keys come from the same code the page uses: local geo data -> searchGeoIdsByGeo -> getBoundaryKey.
 * Resumable: keys already on disk are skipped. Misses: data-out/boundaries/neighborhood-misses.txt.
 * Run: npx tsx scripts/boundaries/crawl-upstream.mjs [limit]
 */
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { initialGeoData, getGeoData } from '../../data/index.js';
import { searchGeoIdsByGeo, getBoundaryKey, isBoundaryRings } from '../../helpers/geo.ts';
import soaConfig from '../../server/soa/config.ts';

const OUT_DIR = 'data-out/boundaries/out';
const MISS_FILE = 'data-out/boundaries/neighborhood-misses.txt';
const CONCURRENCY = 10;
const RETRIES = 2;
const TIMEOUT_MS = 10000;
const PROGRESS_EVERY = 500;
const limit = parseInt(process.argv[2] || '', 10) || Infinity;
const DOMAIN = soaConfig.geoBoundaryDomain;
if (!DOMAIN) {
	throw new Error('GEO_BOUNDARY_DOMAIN not set (server/soa/.env.local)');
}

/** Every neighborhood key, built the way the page builds it (searchGeoIdsByGeo -> getBoundaryKey). */
function collectKeys(data) {
	const keys = new Set();
	for (const item of data.neighborhood || []) {
		const ids = searchGeoIdsByGeo(
			{ type: 'neighborhood', state: item.state, city: item.city, neighborhood: item.neighborhood },
			data,
		);
		const key = getBoundaryKey(ids?.geo);
		if (key) {
			keys.add(key);
		}
	}
	return [...keys];
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One attempt. Returns { ok, data?, status?, ms, reason }. 4xx is final (no retry). */
async function attempt(key) {
	const started = performance.now();
	try {
		const res = await fetch(`${DOMAIN}/${encodeURIComponent(key)}`, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		const ms = performance.now() - started;
		if (!res.ok) {
			return {
				ok: false,
				status: res.status,
				ms,
				retry: res.status >= 500,
				reason: `http ${res.status}`,
			};
		}
		const raw = await res.json();
		return isBoundaryRings(raw)
			? { ok: true, data: raw, ms, status: res.status }
			: { ok: false, status: res.status, ms, retry: false, reason: 'invalid body' };
	} catch (err) {
		const ms = performance.now() - started;
		return { ok: false, ms, retry: true, reason: err?.name || 'network error' };
	}
}

/** Up to RETRIES retries with backoff (500ms, 1000ms). */
async function searchBoundaryByKeyWithRetry(key, stats) {
	let last = null;
	for (let i = 0; i <= RETRIES; i++) {
		if (i > 0) {
			await sleep(500 * 2 ** (i - 1));
		}
		last = await attempt(key);
		stats.calls++;
		stats.totalMs += last.ms;
		if (last.ok || !last.retry) {
			break;
		}
	}
	return last;
}

async function main() {
	const started = performance.now();
	await initialGeoData();
	const keys = collectKeys(getGeoData()).slice(0, limit);
	console.log(`keys: ${keys.length}`);

	fs.mkdirSync(OUT_DIR, { recursive: true });
	const existing = new Set(fs.readdirSync(OUT_DIR));
	const misses = new Map(); // key -> reason, this run plus earlier misses still unsaved

	const stats = { calls: 0, totalMs: 0 };
	let saved = 0;
	let skipped = 0;
	let done = 0;
	let next = 0;

	const report = () => {
		fs.writeFileSync(
			MISS_FILE,
			[...misses].map(([key, reason]) => `${key}\t${reason}`).join('\n') +
				(misses.size ? '\n' : ''),
		);
	};

	const progress = () => {
		const elapsed = ((performance.now() - started) / 1000).toFixed(0);
		console.log(
			`progress ${done}/${keys.length} saved=${saved} skipped=${skipped} misses=${misses.size} elapsed=${elapsed}s`,
		);
	};

	const worker = async () => {
		while (next < keys.length) {
			const key = keys[next++];
			const file = path.join(OUT_DIR, key);
			if (existing.has(key)) {
				skipped++;
				misses.delete(key);
			} else {
				const res = await searchBoundaryByKeyWithRetry(key, stats);
				if (res.ok) {
					const tmp = `${file}.tmp`;
					await fs.promises.writeFile(tmp, JSON.stringify(res.data));
					await fs.promises.rename(tmp, file);
					saved++;
					misses.delete(key);
				} else {
					misses.set(key, res.reason);
				}
			}
			done++;
			if (done % PROGRESS_EVERY === 0) {
				progress();
				report();
			}
		}
	};

	await Promise.all(Array.from({ length: CONCURRENCY }, worker));
	report();
	const elapsedS = ((performance.now() - started) / 1000).toFixed(1);
	const avg = stats.calls ? (stats.totalMs / stats.calls).toFixed(0) : 'n/a';
	console.log(
		`done: total=${keys.length} saved=${saved} skipped=${skipped} misses=${misses.size} ` +
			`calls=${stats.calls} avg_ms_per_call=${avg} elapsed=${elapsedS}s`,
	);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
