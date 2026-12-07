// Builds a geo profile from public sources. Manual run. Requirement: notes/requirements/REQ-20261207-geo-profile.md
// Usage: npm run sync:profile -- --state TX --city Austin
// Sources so far: Census Gazetteer (area), Wikidata (description, aka, elevation, capital/seat tags).
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { CsvTable } from '../helpers/geoSync.ts';
import { getCityPath } from '../helpers/geo.ts';
import {
	ACS_VARS,
	addSource,
	acsSections,
	NORMALS_VARS,
	censusPlaceName,
	collegeFields,
	hospitalFields,
	emptyProfile,
	geoProfileId,
	mergeAka,
	profileTags,
	validateProfile,
	weatherFields,
} from '../helpers/geoProfile.ts';

const root = process.cwd();
const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : '');
const state = arg('--state').toUpperCase();
const city = arg('--city');
if (!state || !city) {
	console.error('Usage: npm run sync:profile -- --state TX --city Austin');
	process.exit(1);
}

dotenv.config({ path: path.join(root, '.env.local') });
const GAZ_YEAR = 2024;
const ACS_YEAR = 2024;
const censusKey = process.env.CENSUS_API_KEY || '';
const UA = 'geo-profile-script/1.0';
const rawDir = path.join(root, 'dist/geo-profile-raw');
fs.mkdirSync(rawDir, { recursive: true });

// Cached GET: raw responses kept in dist/ so a re-run does not refetch.
async function getText(url, file, init = {}) {
	const cached = path.join(rawDir, file);
	if (fs.existsSync(cached)) return fs.readFileSync(cached, 'utf8');
	const res = await fetch(url, { headers: { 'User-Agent': UA, ...(init.headers || {}) } });
	if (!res.ok) throw new Error(`HTTP ${res.status} ${url.replace(/key=[^&]*/, "key=***")}`);
	const text = await res.text();
	fs.writeFileSync(cached, text);
	return text;
}

// 1. Local city row.
const cities = new CsvTable(fs.readFileSync(path.join(root, 'data/csv/uscities.csv'), 'utf8'));
const row = cities.rows.find(
	(r) =>
		cities.get(r, 'state_id') === state &&
		cities.get(r, 'city_ascii').toLowerCase() === city.toLowerCase(),
);
if (!row) {
	console.error(`city not found: ${city}, ${state}`);
	process.exit(1);
}
const name = cities.get(row, 'city');
const lat = Number(cities.get(row, 'lat'));
const lng = Number(cities.get(row, 'lng'));
const population = Number(cities.get(row, 'population'));
const profile = emptyProfile(geoProfileId('city', cities.get(row, 'id')));
// The profile is keyed by the geo path (same as the search rows and page URLs).
profile.path = getCityPath(cities.get(row, 'city_ascii'), state);
const src = (key, value) => addSource(profile.sources, key, value);
const localSrc = {
	name: 'simplemaps US cities (data/csv/uscities.csv)',
	url: 'data/csv/uscities.csv',
};

Object.assign(profile.basicInfo, {
	name,
	state,
	county: cities.get(row, 'county_name'),
	countyFips: cities.get(row, 'county_fips'),
	lat,
	lng,
	timezone: cities.get(row, 'timezone'),
	population,
});
for (const f of ['name', 'state', 'county', 'countyFips', 'lat', 'lng', 'timezone', 'population']) {
	src(`basicInfo.${f}`, localSrc);
}

// 2. Census Gazetteer place file for the state: area and the GNIS code (ANSICODE).
const report = { missing: [] };
const fips = cities.get(row, 'county_fips').slice(0, 2);
const gazUrl = `https://www2.census.gov/geo/docs/maps-data/data/gazetteer/${GAZ_YEAR}_Gazetteer/${GAZ_YEAR}_gaz_place_${fips}.txt`;
const gaz = (await getText(gazUrl, `gaz_place_${GAZ_YEAR}_${fips}.txt`))
	.split('\n')
	.map((l) => l.split('\t').map((v) => v.trim()));
const head = gaz[0];
const col = (r, n) => r[head.indexOf(n)];
// Same name in one state (e.g. a city and a CDP): take the closest point.
const place = gaz
	.slice(1)
	.filter((r) => censusPlaceName(col(r, 'NAME')) === name.toLowerCase())
	.sort(
		(a, b) =>
			Math.hypot(col(a, 'INTPTLAT') - lat, col(a, 'INTPTLONG') - lng) -
			Math.hypot(col(b, 'INTPTLAT') - lat, col(b, 'INTPTLONG') - lng),
	)[0];
const gazSrc = { name: `Census Gazetteer ${GAZ_YEAR} places`, url: gazUrl, year: GAZ_YEAR };
if (place) {
	Object.assign(profile.basicInfo, {
		placeGeoid: col(place, 'GEOID'),
		areaLandSqmi: Number(col(place, 'ALAND_SQMI')),
		areaWaterSqmi: Number(col(place, 'AWATER_SQMI')),
	});
	for (const f of ['placeGeoid', 'areaLandSqmi', 'areaWaterSqmi']) src(`basicInfo.${f}`, gazSrc);
} else report.missing.push('census place');

// 3. Wikidata by GNIS id (P590): description, aliases, nicknames, elevation, capital-of.
let facts = { population };
if (place) {
	const gnis = String(Number(col(place, 'ANSICODE')));
	const query = `SELECT ?item ?desc ?elev
  (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts)
  (GROUP_CONCAT(DISTINCT ?nick; separator="|") AS ?nicks)
  (MAX(?isState) AS ?stateCap) (MAX(?isCounty) AS ?countySeat)
WHERE {
  ?item wdt:P590 "${gnis}".
  OPTIONAL { ?item schema:description ?desc FILTER(LANG(?desc) = "en") }
  OPTIONAL { ?item skos:altLabel ?alt FILTER(LANG(?alt) = "en") }
  OPTIONAL { ?item wdt:P1449 ?nick FILTER(LANG(?nick) = "en") }
  OPTIONAL { ?item wdt:P2044 ?elev }
  OPTIONAL { ?item wdt:P1376 ?cap. BIND(EXISTS { ?cap wdt:P31/wdt:P279* wd:Q35657 } AS ?isState)
             BIND(EXISTS { ?cap wdt:P31/wdt:P279* wd:Q47168 } AS ?isCounty) }
} GROUP BY ?item ?desc ?elev LIMIT 1`;
	const url = `https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`;
	const hit = JSON.parse(
		await getText(url, `wikidata_gnis_${gnis}.json`, {
			headers: { Accept: 'application/sparql-results+json' },
		}),
	).results.bindings[0];
	if (hit) {
		const item = hit.item.value.split('/').pop();
		const wdSrc = { name: `Wikidata ${item}`, url: hit.item.value };
		const list = (v) => (v?.value ? v.value.split('|') : []);
		profile.aka = mergeAka(name, list(hit.nicks), list(hit.alts));
		src('aka', wdSrc);
		if (hit.desc) {
			profile.description = hit.desc.value;
			src('description', wdSrc);
		}
		profile.basicInfo.wikidataId = item;
		src('basicInfo.wikidataId', wdSrc);
		if (hit.elev) {
			profile.basicInfo.elevationM = Math.round(Number(hit.elev.value));
			src('basicInfo.elevationM', wdSrc);
		}
		facts = {
			...facts,
			isStateCapital: hit.stateCap?.value === 'true',
			isCountySeat: hit.countySeat?.value === 'true',
		};
		src('tags', { name: 'rules over profile facts (helpers/geoProfile.ts)', url: wdSrc.url });

		// Stable facts: founded year, area codes, website, sister cities.
		const factsQuery = `SELECT ?p ?v ?label WHERE {
  VALUES ?p { wdt:P571 wdt:P473 wdt:P856 wdt:P190 }
  wd:${item} ?p ?v.
  OPTIONAL { ?v rdfs:label ?label FILTER(LANG(?label) = "en") }
}`;
		const factRows = JSON.parse(
			await getText(
				`https://query.wikidata.org/sparql?query=${encodeURIComponent(factsQuery)}`,
				`wikidata_facts_${item}.json`,
				{ headers: { Accept: 'application/sparql-results+json' } },
			),
		).results.bindings;
		const values = (prop) =>
			factRows.filter((r) => r.p.value.endsWith(`/${prop}`)).map((r) => r.label?.value || r.v.value);
		const founded = values('P571').map((d) => Number(String(d).slice(0, 4))).filter(Boolean).sort()[0];
		const stable = {
			foundedYear: founded,
			areaCodes: [...new Set(values('P473'))].sort(),
			website: values('P856')[0],
			sisterCities: [...new Set(values('P190'))].sort(),
		};
		for (const [f, value] of Object.entries(stable)) {
			if (value === undefined || (Array.isArray(value) && !value.length)) continue;
			profile.basicInfo[f] = value;
			src(`basicInfo.${f}`, wdSrc);
		}

		// Landmarks: places located in the city with map coordinates, ranked by how many
		// Wikipedia languages cover them. Businesses, events, periodicals, neighborhoods and CDPs are left out.
		const landmarkQuery = `SELECT ?x ?label ?links WHERE {
  ?x wdt:P131 wd:${item}; wdt:P625 ?coord; wikibase:sitelinks ?links; rdfs:label ?label.
  FILTER(LANG(?label) = "en")
  FILTER NOT EXISTS { ?x wdt:P31/wdt:P279* ?skip.
    VALUES ?skip { wd:Q4830453 wd:Q1656682 wd:Q1002697 wd:Q123705 wd:Q498162 wd:Q5 } }
} ORDER BY DESC(?links) LIMIT 10`;
		const landmarks = JSON.parse(
			await getText(
				`https://query.wikidata.org/sparql?query=${encodeURIComponent(landmarkQuery)}`,
				`wikidata_landmarks_${item}.json`,
				{ headers: { Accept: 'application/sparql-results+json' } },
			),
		).results.bindings.map((r) => r.label.value);
		if (landmarks.length) {
			profile.qualityOfLife.landmarks = [...new Set(landmarks)];
			src('qualityOfLife.landmarks', wdSrc);
		}
		facts.sisterCities = stable.sisterCities.length;
	} else report.missing.push('wikidata');
}
// 3a. Metro area (CBSA) from the Census geocoder at the city point, no key.
const geoUrl = `https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=${lng}&y=${lat}&benchmark=Public_AR_Current&vintage=Current_Current&layers=all&format=json`;
const cbsa = JSON.parse(await getText(geoUrl, `census_geocoder_${profile.id.replace(':', '-')}.json`)).result
	?.geographies?.['Metropolitan Statistical Areas']?.[0];
const geocoderSrc = { name: 'Census Geocoder (current vintage)', url: 'https://geocoding.geo.census.gov/geocoder/' };
if (cbsa) {
	profile.basicInfo.metroArea = cbsa.NAME;
	profile.basicInfo.metroCbsa = cbsa.GEOID;
	src('basicInfo.metroArea', geocoderSrc);
	src('basicInfo.metroCbsa', geocoderSrc);
}

// 3b. Census ACS 5-year for the place (needs CENSUS_API_KEY). The key is sent but never cached or logged.
async function acsRow(year, vars) {
	const query = `get=${vars.join(',')}&for=place:${col(place, 'GEOID').slice(2)}&in=state:${fips}`;
	const text = await getText(
		`https://api.census.gov/data/${year}/acs/acs5?${query}&key=${censusKey}`,
		`acs5_${year}_${col(place, 'GEOID')}_${vars.length}.json`,
	);
	const [names, values] = JSON.parse(text);
	return Object.fromEntries(names.map((n, i) => [n, values[i]]));
}
if (place && censusKey) {
	const row = await acsRow(ACS_YEAR, ACS_VARS);
	const past = await acsRow(ACS_YEAR - 5, ['B01003_001E']);
	const acsSrc = {
		name: `Census ACS 5-year ${ACS_YEAR}`,
		url: `https://api.census.gov/data/${ACS_YEAR}/acs/acs5`,
		year: ACS_YEAR,
	};
	for (const [section, fields] of Object.entries(acsSections(row, Number(past.B01003_001E)))) {
		Object.assign(profile[section], fields);
		for (const f of Object.keys(fields)) src(`${section}.${f}`, acsSrc);
	}
	// City population: ACS is the official count; the CSV value can be an urban-area figure.
	profile.basicInfo.population = profile.demographics.population;
	src('basicInfo.population', acsSrc);
	facts.population = profile.demographics.population;
	if (cbsa) {
		const metroText = await getText(
			`https://api.census.gov/data/${ACS_YEAR}/acs/acs5?get=B01003_001E&for=metropolitan%20statistical%20area/micropolitan%20statistical%20area:${cbsa.GEOID}&key=${censusKey}`,
			`acs5_${ACS_YEAR}_cbsa_${cbsa.GEOID}.json`,
		);
		profile.basicInfo.metroPopulation = Number(JSON.parse(metroText)[1][0]);
		src('basicInfo.metroPopulation', acsSrc);
		facts.metroPopulation = profile.basicInfo.metroPopulation;
	}
} else if (place) report.missing.push('census acs (set CENSUS_API_KEY)');

// 3c. NOAA climate normals 1991-2020: nearest station within ~30 km that has temperature and rain.
const NORMALS = 'normals-annualseasonal-1991-2020';
const box = [lat + 0.3, lng - 0.3, lat - 0.3, lng + 0.3].map((n) => n.toFixed(4)).join(',');
const search = JSON.parse(
	await getText(
		`https://www.ncei.noaa.gov/access/services/search/v1/data?dataset=${NORMALS}&bbox=${box}&limit=50`,
		`normals_search_${profile.id.replace(':', '-')}.json`,
	),
);
const station = search.results
	.map((r) => ({
		...r.stations[0],
		types: new Set(r.stations[0].dataTypes.map((t) => t.id)),
		lng: r.boundingPoints[0].coordinates[0],
		lat: r.boundingPoints[0].coordinates[1],
	}))
	.filter((s) => s.types.has('ANN-TMAX-AVGNDS-GRTH090') && s.types.has('ANN-PRCP-NORMAL'))
	.sort((a, b) => Math.hypot(a.lat - lat, a.lng - lng) - Math.hypot(b.lat - lat, b.lng - lng))[0];
if (station) {
	const url = `https://www.ncei.noaa.gov/access/services/data/v1?dataset=${NORMALS}&stations=${station.id}&dataTypes=${NORMALS_VARS.join(',')}&format=json`;
	const [normals] = JSON.parse(await getText(url, `normals_${station.id}.json`));
	const weatherSrc = { name: `NOAA Climate Normals 1991-2020, station ${station.id} (${station.name})`, url, year: 2020 };
	const fields = { ...weatherFields(normals || {}), weatherStation: station.name };
	Object.assign(profile.qualityOfLife, fields);
	for (const f of Object.keys(fields)) src(`qualityOfLife.${f}`, weatherSrc);
} else report.missing.push('noaa normals station');

// 3d. CMS hospitals in the city. CMS blocks scripted requests, so the file is downloaded by hand:
// https://data.cms.gov/provider-data/dataset/xubh-q36u → data/sources/cms-hospitals.csv
const cmsFile = path.join(root, 'data/sources/cms-hospitals.csv');
if (fs.existsSync(cmsFile)) {
	const cms = new CsvTable(fs.readFileSync(cmsFile, 'utf8'));
	// "Facility Name" → facility_name, the same keys as the CMS API.
	const keys = cms.header.map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''));
	const rows = cms.rows
		.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])))
		.filter((r) => r.state === state && String(r.city_town || r.citytown || '').toLowerCase() === name.toLowerCase());
	const hospitals = hospitalFields(rows);
	const cmsSrc = { name: 'CMS Hospital General Information (xubh-q36u), downloaded file', url: 'https://data.cms.gov/provider-data/dataset/xubh-q36u' };
	Object.assign(profile.qualityOfLife, hospitals);
	for (const f of Object.keys(hospitals)) src(`qualityOfLife.${f}`, cmsSrc);
	facts.emergencyHospitals = hospitals.emergencyHospitals;
} else report.missing.push('cms hospitals (download to data/sources/cms-hospitals.csv)');

// 3e. Colleges in the city (IPEDS directory via the Urban Institute Education Data API, no key).
const IPEDS_YEAR = 2024;
const ipedsUrl = `https://educationdata.urban.org/api/v1/college-university/ipeds/directory/${IPEDS_YEAR}/?fips=${Number(fips)}`;
const ipedsRows = JSON.parse(await getText(ipedsUrl, `ipeds_${IPEDS_YEAR}_${fips}.json`)).results.filter(
	(r) => String(r.city).toLowerCase() === name.toLowerCase(),
);
const colleges = collegeFields(ipedsRows);
const ipedsSrc = { name: `IPEDS directory ${IPEDS_YEAR} (Urban Institute Education Data API)`, url: ipedsUrl, year: IPEDS_YEAR };
Object.assign(profile.education, colleges);
for (const f of Object.keys(colleges)) src(`education.${f}`, ipedsSrc);
facts.largeUniversities = colleges.largeUniversities;

// 4. Hand-kept aliases (data/geo-aka.csv): famous nicknames missing upstream.
const akaTable = new CsvTable(fs.readFileSync(path.join(root, 'data/geo-aka.csv'), 'utf8'));
const akaRow = akaTable.rows.find(
	(r) => akaTable.get(r, 'state_id') === state && akaTable.get(r, 'name') === name,
);
if (akaRow) {
	profile.aka = mergeAka(name, akaTable.get(akaRow, 'aka').split('|'), profile.aka);
	src('aka', { name: 'hand-kept aliases (data/geo-aka.csv)', url: 'data/geo-aka.csv' });
}

profile.tags = profileTags(facts);
profile.updatedAt = new Date().toISOString();

const problems = validateProfile(profile);
const outFile = path.join(root, 'data/geo-profile', `${profile.path}.json`);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(profile, null, '\t') + '\n');
console.log(`wrote ${path.relative(root, outFile)}`);
console.log(
	`missing: ${report.missing.join(', ') || 'none'}; problems: ${problems.join(', ') || 'none'}`,
);
