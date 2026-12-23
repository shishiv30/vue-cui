// Downloads a free-license photo per state and top city from Wikimedia. Manual run.
// Counties use their state's photo: only those in the override file, or `--type county`, are fetched.
// Usage: npm run sync:geo-images -- [--type state|county|city] [--state TX] [--check]
// Resumable: places already in data/geo-images.csv are skipped. To replace a photo, add a row to
// data/geo-images-override.csv (path, commons_file) and rerun. Docs: docs/open-data-sync.md
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { initialGeoData } from '../data/index.js';
import { stateDict } from '../helpers/geo.ts';
import { guardCell, parseCsv, readCell, toCsv } from '../helpers/geoSync.ts';
import { COMMONS_API, WIKIPEDIA_API, wikidataUrl } from './lib/endpoints.mjs';

const root = process.cwd();
const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] || '' : '');
const onlyType = arg('--type');
const onlyState = arg('--state').toUpperCase();

const TOP_CITIES = 500;
const WIDTH = { state: 1280, city: 1280, county: 960 };
const MIN_WIDTH = 1200;
const MIN_WIDTH_RELAXED = 800;
const PAUSE_MS = 200;
const UA = 'geo-image-script/1.0';
const COLUMNS = [
	'path',
	'file',
	'width',
	'height',
	'author',
	'license',
	'license_url',
	'source_url',
];
const indexFile = path.join(root, 'data/geo-images.csv');
const overrideFile = path.join(root, 'data/geo-images-override.csv');
const imageDir = path.join(root, 'client/assets/images/geo');

const BAD =
	/\b(maps?|flags?|seal|logo|locator|highlight\w*|montage|collage|coat of arms|census|signs?|signage|marker|plaque|plate|portrait|painting|drawing|sketch|lithograph|engraving|postcard|museum of|interior|lobby|church|cemetery|grave\w*|tomb\w*|school|house|home|hotel|motel|jail|prison|store|restaurant|wreck\w*|accident|crash|police|sheriff|soldiers?|parade|aircraft|airplane|helicopter|locomotive|truck|insect|butterfly|spider|snake|bird|deer|flower|fossil|skull|damage|burn\w*|fema|usace|naip)\b/i;
const GOOD = {
	city: /\b(skyline|downtown|cityscape|aerial|panorama|view|waterfront|riverfront|main street)\b/i,
	county:
		/\b(landscape|scenery|view|vista|overlook|panorama|aerial|skyline|sunset|sunrise|river|lake|creek|bay|beach|coast|mountains?|hills?|canyon|valley|prairie|plains?|desert|forest|ranch\w*|farm\w*|falls|countryside|scenic|road|highway|wildflowers?|bluebonnets?)\b/i,
};
GOOD.state = GOOD.county;
/** Commons category names that differ from the state name. */
const STATE_CATEGORY = {
	GA: 'Georgia (U.S. state)',
	NY: 'New York (state)',
	WA: 'Washington (state)',
	DC: 'Washington, D.C.',
};
const FREE = /^(public domain|pd\b|cc0|cc[ -]by(-sa)?[ -]\d)/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One request at a time; waits when the server says it is busy. */
async function get(url, tries = 6) {
	for (let i = 1; ; i++) {
		await sleep(PAUSE_MS);
		let wait = 10 * i;
		let reason = '';
		try {
			const res = await fetch(url, {
				headers: { 'User-Agent': UA },
				signal: AbortSignal.timeout(60000),
			});
			if (res.ok) {
				const body = Buffer.from(await res.arrayBuffer());
				if (!/json/.test(res.headers.get('content-type') || '')) return body;
				const json = JSON.parse(body.toString('utf8'));
				if (!json.error) return json;
				reason = json.error.code;
				if (!/busy|maxlag|ratelimited/.test(reason)) throw new Error(`API ${reason}`);
			} else {
				reason = `HTTP ${res.status}`;
				if (res.status !== 429 && res.status < 500) throw new Error(`${reason} ${url}`);
				wait = Number(res.headers.get('retry-after')) || wait;
			}
		} catch (err) {
			if (i >= tries || /^(API|HTTP) /.test(err.message)) throw err;
			reason = err.message;
		}
		if (i >= tries) throw new Error(`${reason} ${url}`);
		console.log(`  wait ${wait}s (${reason})`);
		await sleep(wait * 1000);
	}
}

const api = (base, params) =>
	get(
		`${base}?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params })}`,
	);

const plain = (html) =>
	String(html ?? '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&(nbsp|#160);/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

const infoParams = (width) => ({
	prop: 'imageinfo',
	iiprop: 'url|size|mime|extmetadata',
	iiurlwidth: String(width),
	iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|DateTimeOriginal|Assessments',
});

function toFile(page) {
	const info = page.imageinfo?.[0];
	if (!info) return null;
	const meta = (key) => plain(info.extmetadata?.[key]?.value);
	return {
		title: page.title.replace(/^File:/, ''),
		width: info.width,
		height: info.height,
		mime: info.mime,
		thumb: info.thumburl || info.url,
		source: info.descriptionurl,
		author: meta('Artist').slice(0, 120) || 'Unknown author',
		license: meta('LicenseShortName'),
		licenseUrl: info.extmetadata?.LicenseUrl?.value || '',
		year: Number(meta('DateTimeOriginal').match(/\b(1[6-9]|20)\d\d\b/)?.[0]) || 0,
		assessed: /featured|quality/.test(meta('Assessments')),
	};
}

/** Photo shape, size and license rules. A courthouse passes: it is the county fallback. */
function usable(file, minWidth) {
	const ratio = file.width / file.height;
	return (
		/^image\/(jpeg|png|webp)$/.test(file.mime) &&
		file.width >= minWidth &&
		ratio >= 1.2 &&
		ratio <= 3 &&
		FREE.test(file.license) &&
		!BAD.test(file.title.replace(/_/g, ' '))
	);
}

async function filesByTitle(titles, width) {
	const files = new Map();
	for (let i = 0; i < titles.length; i += 50) {
		const batch = titles.slice(i, i + 50).map((t) => `File:${t.replace(/_/g, ' ')}`);
		const { query } = await api(COMMONS_API, { titles: batch.join('|'), ...infoParams(width) });
		for (const page of query?.pages || []) {
			const file = toFile(page);
			if (file) files.set(file.title, file);
		}
	}
	return files;
}

/** Best photo of a Commons category, or null: looks like a view, not historic, no courthouse. */
async function bestInCategory(type, category) {
	const { query } = await api(COMMONS_API, {
		generator: 'categorymembers',
		gcmtitle: `Category:${category}`,
		gcmtype: 'file',
		gcmlimit: '50',
		...infoParams(WIDTH[type]),
	});
	const score = (f) => (GOOD[type].test(f.title) ? 2 : 0) + (f.assessed ? 1.5 : 0);
	return (
		(query?.pages || [])
			.map(toFile)
			.filter((f) => f && usable(f, MIN_WIDTH) && (!f.year || f.year >= 1995))
			.filter((f) => score(f) > 0 && !/court\s?house/i.test(f.title))
			.sort((a, b) => score(b) - score(a) || b.width - a.width)[0] || null
	);
}

/** Commons categories of a place, best first. Categories, not search: search is often too busy. */
function categories({ type, name, state }) {
	const full = stateDict[state];
	if (type === 'state') return [`Landscapes of ${STATE_CATEGORY[state] || full}`];
	if (type === 'county') {
		const county = `${name}, ${full}`;
		return [`Nature of ${county}`, `Geography of ${county}`, county];
	}
	const city = `${name}, ${full}`;
	// Always with the state: `Skylines of Paris` is not Paris, Texas.
	return [`Skylines of ${city}`, `Downtown ${city}`, city];
}

/** Main Wikipedia photo of each city: path → Commons file title. */
async function cityPhotos(places) {
	const found = new Map();
	const byTitle = new Map(places.map((p) => [`${p.name}, ${stateDict[p.state]}`, p.path]));
	const titles = [...byTitle.keys()];
	for (let i = 0; i < titles.length; i += 50) {
		const { query } = await api(WIKIPEDIA_API, {
			prop: 'pageimages',
			piprop: 'name',
			pilimit: '50',
			redirects: '1',
			titles: titles.slice(i, i + 50).join('|'),
		});
		const from = new Map((query.redirects || []).map((r) => [r.to, r.from]));
		for (const page of query.pages || []) {
			const place = byTitle.get(page.title) || byTitle.get(from.get(page.title));
			if (place && page.pageimage) found.set(place, page.pageimage.replace(/_/g, ' '));
		}
	}
	return found;
}

/** Wikidata photo (P18) of every county by FIPS code: path → Commons file title. */
async function countyPhotos(places) {
	const { results } = await get(
		wikidataUrl(
			'SELECT ?fips (SAMPLE(?img) AS ?image) WHERE { ?c wdt:P882 ?fips; wdt:P18 ?img } GROUP BY ?fips',
		) + '&format=json',
	);
	const byFips = new Map(
		results.bindings.map((b) => [
			b.fips.value,
			decodeURIComponent(b.image.value.split('/').pop()).replace(/_/g, ' '),
		]),
	);
	return new Map(places.filter((p) => byFips.has(p.fips)).map((p) => [p.path, byFips.get(p.fips)]));
}

function readCsv(file) {
	if (!fs.existsSync(file)) return [];
	const [header, ...rows] = parseCsv(fs.readFileSync(file, 'utf8'));
	return rows.map((row) => Object.fromEntries(header.map((key, i) => [key, readCell(row[i])])));
}

const index = new Map(readCsv(indexFile).map((row) => [row.path, row]));
const overrides = new Map(readCsv(overrideFile).map((row) => [row.path, row.commons_file]));

function saveIndex() {
	const rows = [...index.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
	const cells = rows.map((row) => COLUMNS.map((key) => guardCell(String(row[key] ?? ''))));
	fs.writeFileSync(indexFile, toCsv([COLUMNS, ...cells]) + '\n');
}

async function save(place, file) {
	const width = Math.min(WIDTH[place.type], file.width);
	const height = Math.round((width * file.height) / file.width);
	const out = path.join(imageDir, `${place.path}.webp`);
	fs.mkdirSync(path.dirname(out), { recursive: true });
	const input = await get(file.thumb);
	const size = ['-resize', String(width), String(height)];
	const run = spawnSync('cwebp', ['-quiet', '-q', '65', ...size, '-o', out, '--', '-'], { input });
	if (run.error || run.status !== 0) {
		throw new Error(`cwebp: ${run.error?.message || run.stderr}`);
	}
	index.set(place.path, {
		path: place.path,
		file: `/geo/${place.path}.webp`,
		width,
		height,
		author: file.author,
		license: file.license,
		license_url: file.licenseUrl,
		source_url: file.source,
	});
	saveIndex();
}

/** Every index row has its file, author, license and source. */
function check(places) {
	const broken = [...index.values()].filter(
		(row) =>
			!row.author ||
			!row.license ||
			!row.source_url ||
			!fs.existsSync(path.join(imageDir, '..', row.file)),
	);
	const bytes = [...index.values()]
		.map((row) => path.join(imageDir, '..', row.file))
		.filter((file) => fs.existsSync(file))
		.reduce((sum, file) => sum + fs.statSync(file).size, 0);
	const missing = places.filter((p) => !index.has(p.path)).map((p) => p.path);
	console.log(`images ${index.size}, ${(bytes / 1e6).toFixed(1)} MB, broken ${broken.length}`);
	console.log(`missing ${missing.length} of ${places.length}: ${missing.join(' ')}`);
	broken.forEach((row) => console.error(`broken: ${row.path}`));
	return broken.length === 0;
}

const data = await initialGeoData();
const places = [
	...data.state.map((s) => ({ type: 'state', path: s.path, name: s.name, state: s.state })),
	...data.city
		.filter((c) => c.state !== 'PR')
		.slice(0, TOP_CITIES)
		.map((c) => ({ type: 'city', path: c.path, name: c.city, state: c.state })),
	...data.county.map((c) => ({
		type: 'county',
		path: c.path,
		name: c.county,
		state: c.state,
		fips: c.id,
	})),
].filter(
	(p) =>
		(onlyType ? p.type === onlyType : p.type !== 'county' || overrides.has(p.path)) &&
		(!onlyState || p.state === onlyState),
);

if (!args.includes('--check')) {
	const isDone = (p) => {
		const row = index.get(p.path);
		const wanted = overrides.get(p.path);
		if (!row) return false;
		return !wanted || decodeURIComponent(row.source_url).replace(/_/g, ' ').endsWith(wanted);
	};
	const todo = places.filter((p) => !isDone(p));
	console.log(`${todo.length} to do of ${places.length}`);
	const stats = { override: 0, main: 0, category: 0, failed: 0 };
	for (const type of ['state', 'city', 'county']) {
		const list = todo.filter((p) => p.type === type);
		if (!list.length) continue;
		const photos = type === 'city' ? await cityPhotos(list) : new Map();
		if (type === 'county') (await countyPhotos(list)).forEach((v, k) => photos.set(k, v));
		const wanted = list.map((p) => overrides.get(p.path)).filter(Boolean);
		const files = await filesByTitle([...photos.values(), ...wanted], WIDTH[type]);
		for (const place of list) {
			try {
				const main = files.get(photos.get(place.path));
				let how = 'override';
				let file = overrides.has(place.path) && files.get(overrides.get(place.path));
				if (!file && type === 'city' && main && usable(main, MIN_WIDTH)) {
					[file, how] = [main, 'main'];
				}
				for (const category of file ? [] : categories(place)) {
					file = await bestInCategory(type, category);
					how = 'category';
					if (file) break;
				}
				if (!file && main && usable(main, MIN_WIDTH_RELAXED)) [file, how] = [main, 'main'];
				if (!file) {
					console.log(`- ${place.path}: none`);
					continue;
				}
				await save(place, file);
				stats[how]++;
				console.log(`+ ${place.path} [${how}] ${file.title}`);
			} catch (err) {
				stats.failed++;
				console.error(`! ${place.path}: ${err.message}`);
			}
		}
	}
	console.log(stats);
}
process.exitCode = check(places) ? 0 : 1;
