// Downloads the official NCES bulk school files into data/nces-raw/ (git-ignored) and unpacks them.
// Files (latest available, URLs are read from the NCES pages, not hard-coded):
//   CCD school directory, membership, staff, lunch, school file  (nces.ed.gov/ccd/files.asp API)
//   PSS private school public-use file                          (nces.ed.gov/surveys/pss/pssdata.asp)
//   EDGE public + private school geocodes                       (nces.ed.gov/programs/edge/Geographic/SchoolLocations)
// Writes data/nces-raw/manifest.json (url, year, file name per source) for scripts/nces-build.mjs.
// Usage: npm run sync:nces [-- --force]
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import AdmZip from 'adm-zip';

const root = process.cwd();
const rawDir = path.join(root, 'data/nces-raw');
const force = process.argv.includes('--force');
const UA = { 'user-agent': 'Mozilla/5.0' };
const BASE = 'https://nces.ed.gov';
const CCD_API = `${BASE}/ccd/datatables/api`;

const log = (msg) => console.log(`[nces] ${msg}`);

async function getText(url, tries = 3) {
	for (let i = 1; ; i++) {
		try {
			const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.text();
		} catch (err) {
			if (i >= tries) throw new Error(`${err.message} ${url}`);
			await new Promise((r) => setTimeout(r, 1000 * i));
		}
	}
}

// Zip bytes are valid when adm-zip can read the central directory (a cut download cannot).
function validZip(file) {
	try {
		new AdmZip(file).getEntries();
		return true;
	} catch {
		return false;
	}
}

// NCES stalls on big files now and then: curl resumes (-C -) until the zip is complete.
async function download(url, file, tries = 12) {
	if (!force && fs.existsSync(file) && (!file.endsWith('.zip') || validZip(file))) {
		log(`have ${path.basename(file)}`);
		return;
	}
	if (force) fs.rmSync(file, { force: true });
	for (let i = 1; i <= tries; i++) {
		spawnSync(
			'curl',
			['-sL', '-C', '-', '--max-time', '120', '-A', UA['user-agent'], '-o', file, url],
			{ stdio: 'ignore' },
		);
		if (fs.existsSync(file) && (!file.endsWith('.zip') || validZip(file))) {
			log(`got ${path.basename(file)} (${(fs.statSync(file).size / 1e6).toFixed(1)} MB)`);
			return;
		}
		log(`resume ${i} ${path.basename(file)}`);
	}
	throw new Error(`download failed ${url}`);
}

// Unpack only the data tables (csv / txt / dbf), flat, into <dir>. System unzip: some files are > 2 GB.
function unpack(zipFile, dir, ext) {
	fs.mkdirSync(dir, { recursive: true });
	const res = spawnSync('unzip', ['-o', '-j', '-C', '-q', zipFile, `*.${ext}`, '-d', dir]);
	if (res.status !== 0) throw new Error(`unzip failed ${zipFile}`);
}

// CCD: the file tool page is an Angular app over a JSON API. Level 7 = school, 2 = nonfiscal.
async function ccdFiles() {
	const lookup = JSON.parse(await getText(`${CCD_API}/Lookup/`));
	const years = lookup.schoolYears.filter((y) => y.id > 0).sort((a, b) => b.id - a.id);
	for (const y of years) {
		const data = JSON.parse(await getText(`${CCD_API}/File/2/7/${y.id}/0/0/0`));
		const urls = [];
		const walk = (o) => {
			if (Array.isArray(o)) o.forEach(walk);
			else if (o && typeof o === 'object') {
				if (typeof o.fileURL === 'string') urls.push(o.fileURL);
				Object.values(o).forEach(walk);
			}
		};
		walk(data);
		const pick = (code) =>
			urls.find((u) => new RegExp(`/ccd_sch_${code}_\\d{4}_[wl]_\\w+\\.zip$`).test(u));
		const files = {
			directory: pick('029'),
			membership: pick('052'),
			staff: pick('059'),
			lunch: pick('033'),
			school: pick('129'),
		};
		if (files.directory) return { year: y.name, files };
		log(`CCD ${y.name}: no directory file yet, trying the previous year`);
	}
	throw new Error('no CCD directory file found');
}

// PSS: first (newest) public-use csv zip on the data page.
async function pssFile() {
	const page = await getText(`${BASE}/surveys/pss/pssdata.asp`);
	const m = page.match(/href="(zip\/pss(\d{2})(\d{2})_pu_csv\.zip)"/i);
	if (!m) throw new Error('no PSS csv link');
	return { year: `20${m[2]}-${m[3]}`, url: `${BASE}/surveys/pss/${m[1]}` };
}

// EDGE: the newest year whose link is a real path (`~/data/...` links are not published yet).
async function edgeFile(page, kind) {
	const re = new RegExp(
		`href="(/programs/edge/data/EDGE_GEOCODE_${kind}_(\\d{2})(\\d{2})\\.zip)"`,
		'gi',
	);
	const found = [...page.matchAll(re)].sort((a, b) => b[2] + b[3] - (a[2] + a[3]));
	if (!found.length) throw new Error(`no EDGE ${kind} link`);
	const [, href, a, b] = found[0];
	return { year: `20${a}-${b}`, url: `${BASE}${href}` };
}

fs.mkdirSync(rawDir, { recursive: true });
const manifest = { fetched: new Date().toISOString().slice(0, 10), sources: {} };

const ccd = await ccdFiles();
log(`CCD school year ${ccd.year}`);
for (const [key, url] of Object.entries(ccd.files)) {
	if (!url) {
		log(`CCD ${key}: not published for ${ccd.year}`);
		continue;
	}
	const zip = path.join(rawDir, path.basename(url));
	await download(url, zip);
	const dir = path.join(rawDir, `ccd-${key}`);
	unpack(zip, dir, 'csv');
	manifest.sources[`ccd_${key}`] = { year: ccd.year, url, dir: path.basename(dir) };
}

const pss = await pssFile();
log(`PSS ${pss.year}`);
const pssZip = path.join(rawDir, path.basename(pss.url));
await download(pss.url, pssZip);
unpack(pssZip, path.join(rawDir, 'pss'), 'csv');
manifest.sources.pss = { year: pss.year, url: pss.url, dir: 'pss' };

const edgePage = await getText(`${BASE}/programs/edge/Geographic/SchoolLocations`);
for (const [key, kind, pattern] of [
	['edge_public', 'PUBLICSCH', 'txt'], // pipe-delimited, no header
	['edge_private', 'PRIVATESCH', 'dbf'], // dBase table
]) {
	const f = await edgeFile(edgePage, kind);
	log(`EDGE ${kind} ${f.year}`);
	const zip = path.join(rawDir, path.basename(f.url));
	await download(f.url, zip);
	unpack(zip, path.join(rawDir, key), pattern);
	manifest.sources[key] = { year: f.year, url: f.url, dir: key };
}

fs.writeFileSync(path.join(rawDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
log('done: data/nces-raw/manifest.json');
