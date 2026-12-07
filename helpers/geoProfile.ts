import { titleCase } from './geo.js';

// Geo profile: rich info per geo id, kept apart from search data.
// Pure: no IO. scripts/sync-geo-profile.mjs fetches the sources and writes the files.
// Requirement: notes/requirements/REQ-20261207-geo-profile.md

export type GeoProfileSource = { name: string; url: string; year?: number };

export const PROFILE_SECTIONS = [
	'basicInfo',
	'realEstateMarket',
	'demographics',
	'economy',
	'education',
	'qualityOfLife',
	'transportation',
	'safety',
	'taxesAndCosts',
	'environment',
	'development',
] as const;

export type GeoProfile = {
	id: string;
	// Geo path (`tx/austin`): the profile key, file data/geo-profile/<path>.json.
	path: string;
	aka: string[];
	tags: string[];
	description: string;
	// One field can come from several sources (e.g. aka: Wikidata + hand-kept list).
	sources: Record<string, GeoProfileSource[]>;
	updatedAt: string;
} & Record<(typeof PROFILE_SECTIONS)[number], Record<string, any>>;

// Stable id per geo (see the geo pack plan): one prefix per type.
const ID_PREFIX: Record<string, string> = {
	state: 'st',
	county: 'co',
	city: 'ci',
	zipcode: 'zp',
	neighborhood: 'nb',
};

export function geoProfileId(type: string, key: string | number) {
	const prefix = ID_PREFIX[type];
	if (!prefix || key === '' || key == null) throw new Error(`bad geo id ${type}:${key}`);
	return `${prefix}:${key}`;
}

export function emptyProfile(id: string): GeoProfile {
	const profile: any = {
		id,
		path: '',
		aka: [],
		tags: [],
		description: '',
		sources: {},
		updatedAt: '',
	};
	for (const section of PROFILE_SECTIONS) profile[section] = {};
	return profile;
}

// Census place names end with a type word: `Austin city`, `Round Rock city`, `Cedar Park CDP`.
export function censusPlaceName(name: string) {
	return String(name ?? '')
		.replace(
			/\s+(city and borough|consolidated government.*|metropolitan government.*|unified government.*|urban county|city|town|village|borough|municipality|CDP|comunidad|zona urbana)$/i,
			'',
		)
		.trim()
		.toLowerCase();
}

// Unique, trimmed, case-insensitive, without the plain name itself.
export function mergeAka(name: string, ...lists: string[][]) {
	const seen = new Set([name.toLowerCase()]);
	const out: string[] = [];
	for (const value of lists.flat()) {
		const text = String(value ?? '').trim();
		const key = text.toLowerCase();
		if (!text || seen.has(key)) continue;
		seen.add(key);
		out.push(text);
	}
	return out;
}

// Highlight tags from simple facts; more rules come with more sections.
export function profileTags(facts: {
	isStateCapital?: boolean;
	isCountySeat?: boolean;
	population?: number;
	emergencyHospitals?: number;
	largeUniversities?: number;
	metroPopulation?: number;
	sisterCities?: number;
}) {
	const tags: string[] = [];
	if (facts.isStateCapital) tags.push('state-capital');
	if (facts.isCountySeat) tags.push('county-seat');
	// major-metro: the metro area (CBSA) has 1M+ people; falls back to the city when no metro is known.
	if ((facts.metroPopulation ?? facts.population ?? 0) >= 1000000) tags.push('major-metro');
	if ((facts.emergencyHospitals ?? 0) >= 3) tags.push('major-hospitals');
	if ((facts.largeUniversities ?? 0) >= 1) tags.push('university');
	if ((facts.sisterCities ?? 0) >= 3) tags.push('international');
	return tags;
}

// Every field must name a source; returns the list of problems (empty when valid).
export function validateProfile(profile: GeoProfile) {
	const problems: string[] = [];
	if (!/^(st|co|ci|zp|nb):.+/.test(profile.id || '')) problems.push('id');
	for (const section of PROFILE_SECTIONS) {
		for (const field of Object.keys(profile[section] || {})) {
			if (!profile.sources[`${section}.${field}`]?.length)
				problems.push(`no source: ${section}.${field}`);
		}
	}
	if (profile.description && !profile.sources.description?.length)
		problems.push('no source: description');
	return problems;
}

// Census ACS 5-year variables used by the profile (https://api.census.gov/data/<year>/acs/acs5/variables.html).
export const ACS_VARS = [
	'B01003_001E', // total population
	'B01002_001E', // median age
	'B11001_001E', // households
	'B19013_001E', // median household income
	'B17001_001E', // poverty: population checked
	'B17001_002E', // poverty: below poverty level
	'B23025_003E', // civilian labor force
	'B23025_005E', // unemployed
	'B15003_001E', // population 25+
	'B15003_022E', // bachelor's
	'B15003_023E', // master's
	'B15003_024E', // professional
	'B15003_025E', // doctorate
	'B03002_001E', // race/ethnicity total
	'B03002_003E', // white, not Hispanic
	'B03002_004E', // Black, not Hispanic
	'B03002_006E', // Asian, not Hispanic
	'B03002_012E', // Hispanic or Latino
	'B25001_001E', // housing units
	'B25003_001E', // occupied units
	'B25003_002E', // owner occupied
	'B25077_001E', // median home value
	'B25064_001E', // median gross rent
	'B25103_001E', // median real estate taxes
	'B08301_001E', // workers 16+
	'B08301_003E', // drove alone
	'B08301_010E', // public transit
	'B08301_021E', // worked from home
	'B08013_001E', // aggregate travel time to work (minutes)
	'B08303_001E', // workers who commute
];

// ACS marks missing values with large negative numbers (-666666666 and similar).
function acsNum(value: any) {
	const n = Number(value);
	return Number.isFinite(n) && n >= 0 ? n : undefined;
}

function pct(part?: number, total?: number) {
	return part === undefined || !total ? undefined : Math.round((part / total) * 1000) / 10;
}

// Maps one ACS row ({var: value}) to profile sections. `pastPopulation` is the same place 5 years earlier.
export function acsSections(row: Record<string, any>, pastPopulation?: number) {
	const v = (name: string) => acsNum(row[name]);
	const sum = (...names: string[]) =>
		names.every((n) => v(n) !== undefined)
			? names.reduce((s, n) => s + (v(n) as number), 0)
			: undefined;
	const population = v('B01003_001E');
	const homeValue = v('B25077_001E');
	const taxes = v('B25103_001E');
	const commuters = v('B08303_001E');
	const travel = v('B08013_001E');
	const sections: Record<string, Record<string, number | undefined>> = {
		demographics: {
			population,
			medianAge: v('B01002_001E'),
			households: v('B11001_001E'),
			hispanicPct: pct(v('B03002_012E'), v('B03002_001E')),
			whitePct: pct(v('B03002_003E'), v('B03002_001E')),
			blackPct: pct(v('B03002_004E'), v('B03002_001E')),
			asianPct: pct(v('B03002_006E'), v('B03002_001E')),
		},
		economy: {
			medianHouseholdIncome: v('B19013_001E'),
			povertyPct: pct(v('B17001_002E'), v('B17001_001E')),
			unemploymentPct: pct(v('B23025_005E'), v('B23025_003E')),
		},
		education: {
			bachelorOrHigherPct: pct(
				sum('B15003_022E', 'B15003_023E', 'B15003_024E', 'B15003_025E'),
				v('B15003_001E'),
			),
		},
		realEstateMarket: {
			medianHomeValue: homeValue,
			medianGrossRent: v('B25064_001E'),
			ownerOccupiedPct: pct(v('B25003_002E'), v('B25003_001E')),
			housingUnits: v('B25001_001E'),
		},
		transportation: {
			meanCommuteMin:
				travel !== undefined && commuters ? Math.round((travel / commuters) * 10) / 10 : undefined,
			driveAlonePct: pct(v('B08301_003E'), v('B08301_001E')),
			publicTransitPct: pct(v('B08301_010E'), v('B08301_001E')),
			workFromHomePct: pct(v('B08301_021E'), v('B08301_001E')),
		},
		taxesAndCosts: {
			medianRealEstateTaxes: taxes,
			effectivePropertyTaxPct:
				taxes !== undefined && homeValue
					? Math.round((taxes / homeValue) * 10000) / 100
					: undefined,
		},
		development: {
			populationGrowth5yPct:
				population !== undefined && pastPopulation
					? pct(population - pastPopulation, pastPopulation)
					: undefined,
		},
	};
	// Drop empty values so every kept field can carry a source.
	for (const section of Object.values(sections)) {
		for (const key of Object.keys(section)) if (section[key] === undefined) delete section[key];
	}
	return sections;
}

// NOAA 1991-2020 annual climate normals used by the profile (dataset normals-annualseasonal-1991-2020).
export const NORMALS_VARS = [
	'ANN-TAVG-NORMAL', // average temperature (°F)
	'JJA-TMAX-NORMAL', // summer average high (°F)
	'DJF-TMIN-NORMAL', // winter average low (°F)
	'ANN-TMAX-AVGNDS-GRTH090', // days with high >= 90°F
	'ANN-TMIN-AVGNDS-LSTH032', // days with low <= 32°F
	'ANN-PRCP-NORMAL', // precipitation (inches)
	'ANN-PRCP-AVGNDS-GE010HI', // days with >= 0.10 in of rain
	'ANN-SNOW-NORMAL', // snowfall (inches)
];

// Weather level 1 (mild) to 5 (harsh), from extreme days a year.
// Provisional fixed thresholds; replace with quantiles across all US cities (requirement open point).
export const WEATHER_LEVEL_LIMITS = [30, 60, 100, 150];

export function weatherLevel(hotDays: number, freezeDays: number, snowIn: number) {
	const extremeDays = hotDays + freezeDays + snowIn; // 1 inch of snow counts as one harsh day
	return WEATHER_LEVEL_LIMITS.filter((limit) => extremeDays >= limit).length + 1;
}

// Maps one NOAA normals row ({var: value}) to weather fields; missing values are dropped.
export function weatherFields(row: Record<string, any>) {
	const v = (name: string) => {
		const n = Number(String(row[name] ?? '').trim());
		return row[name] === undefined || !Number.isFinite(n) || n < -900 ? undefined : n;
	};
	const fields: Record<string, number | undefined> = {
		avgTempF: v('ANN-TAVG-NORMAL'),
		summerHighF: v('JJA-TMAX-NORMAL'),
		winterLowF: v('DJF-TMIN-NORMAL'),
		hotDays: v('ANN-TMAX-AVGNDS-GRTH090'),
		freezeDays: v('ANN-TMIN-AVGNDS-LSTH032'),
		rainIn: v('ANN-PRCP-NORMAL'),
		rainyDays: v('ANN-PRCP-AVGNDS-GE010HI'),
		snowIn: v('ANN-SNOW-NORMAL'),
	};
	if (fields.hotDays !== undefined && fields.freezeDays !== undefined) {
		fields.weatherLevel = weatherLevel(fields.hotDays, fields.freezeDays, fields.snowIn ?? 0);
	}
	for (const key of Object.keys(fields)) if (fields[key] === undefined) delete fields[key];
	return fields;
}

// CMS Hospital General Information rows for one city.
export function hospitalFields(rows: Record<string, any>[]) {
	const acute = rows.filter((r) => r.hospital_type === 'Acute Care Hospitals');
	const emergency = acute.filter((r) => r.emergency_services === 'Yes');
	const rated = rows.filter((r) => /^[1-5]$/.test(r.hospital_overall_rating));
	return {
		hospitals: rows.length,
		emergencyHospitals: emergency.length,
		childrensHospitals: rows.filter((r) => r.hospital_type === 'Childrens').length,
		topRatedHospitals: rated.filter((r) => Number(r.hospital_overall_rating) >= 4).length,
		hospitalNames: emergency.map((r) => titleCase(String(r.facility_name).replace(/\s+/g, ' '))),
	};
}

// IPEDS size codes: 3 = 5,000-9,999 students, 4 = 10,000-19,999, 5 = 20,000+.
const LARGE_COLLEGE_SIZE = 3;

// IPEDS directory rows (Urban Institute Education Data API) for one city: active, degree-granting only.
export function collegeFields(rows: Record<string, any>[]) {
	const colleges = rows.filter((r) => r.degree_granting === 1 && r.currently_active_ipeds === 1);
	const large = colleges
		.filter((r) => r.inst_size >= LARGE_COLLEGE_SIZE)
		.sort((a, b) => b.inst_size - a.inst_size);
	return {
		colleges: colleges.length,
		fourYearColleges: colleges.filter((r) => r.institution_level === 4).length,
		largeUniversities: large.length,
		largeUniversityNames: large.map((r) => r.inst_name),
	};
}

// Adds a source to a field once (same name = same source).
export function addSource(
	sources: Record<string, GeoProfileSource[]>,
	key: string,
	source: GeoProfileSource,
) {
	const list = (sources[key] ||= []);
	if (!list.some((s) => s.name === source.name)) list.push(source);
}
