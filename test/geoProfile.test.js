import test from 'node:test';
import assert from 'node:assert/strict';
import {
	acsSections,
	addSource,
	collegeFields,
	hospitalFields,
	censusPlaceName,
	emptyProfile,
	geoProfileId,
	mergeAka,
	profileTags,
	validateProfile,
	weatherFields,
	weatherLevel,
} from '../helpers/geoProfile.js';

test('geoProfileId uses one prefix per type', () => {
	assert.equal(geoProfileId('city', 1840019590), 'ci:1840019590');
	assert.equal(geoProfileId('zipcode', '02134'), 'zp:02134');
	assert.throws(() => geoProfileId('road', 1));
});

test('censusPlaceName drops the place type word', () => {
	assert.equal(censusPlaceName('Austin city'), 'austin');
	assert.equal(censusPlaceName('Cedar Park CDP'), 'cedar park');
	assert.equal(censusPlaceName('Nashville-Davidson metropolitan government (balance)'), 'nashville-davidson');
});

test('mergeAka keeps order, drops duplicates and the plain name', () => {
	assert.deepEqual(mergeAka('Austin', ['ATX', 'austin'], ['atx', 'Austin, TX']), ['ATX', 'Austin, TX']);
});

test('profileTags from facts', () => {
	assert.deepEqual(profileTags({ isStateCapital: true, isCountySeat: true, population: 2e6 }), [
		'state-capital',
		'county-seat',
		'major-metro',
	]);
	assert.deepEqual(profileTags({ population: 10 }), []);
});

test('validateProfile requires a source per field', () => {
	const p = emptyProfile('ci:1');
	p.basicInfo.areaLandSqmi = 3;
	assert.deepEqual(validateProfile(p), ['no source: basicInfo.areaLandSqmi']);
	p.sources['basicInfo.areaLandSqmi'] = [{ name: 'x', url: 'y' }];
	assert.deepEqual(validateProfile(p), []);
});

test('acsSections maps ACS values and drops missing ones', () => {
	const s = acsSections(
		{
			B01003_001E: '1000',
			B19013_001E: '-666666666',
			B17001_001E: '900',
			B17001_002E: '90',
			B25077_001E: '500000',
			B25103_001E: '5000',
			B08013_001E: '2400',
			B08303_001E: '100',
		},
		800,
	);
	assert.equal(s.demographics.population, 1000);
	assert.equal('medianHouseholdIncome' in s.economy, false);
	assert.equal(s.economy.povertyPct, 10);
	assert.equal(s.taxesAndCosts.effectivePropertyTaxPct, 1);
	assert.equal(s.transportation.meanCommuteMin, 24);
	assert.equal(s.development.populationGrowth5yPct, 25);
});

test('weatherLevel grows with extreme days', () => {
	assert.equal(weatherLevel(5, 5, 0), 1);
	assert.equal(weatherLevel(120, 12, 0), 4);
	assert.equal(weatherLevel(10, 150, 60), 5);
});

test('weatherFields maps NOAA normals and drops missing values', () => {
	const f = weatherFields({
		'ANN-TAVG-NORMAL': '    70.0',
		'ANN-TMAX-AVGNDS-GRTH090': '   122.8',
		'ANN-TMIN-AVGNDS-LSTH032': '    11.9',
		'ANN-SNOW-NORMAL': ' -9999',
	});
	assert.equal(f.avgTempF, 70);
	assert.equal('snowIn' in f, false);
	assert.equal(f.weatherLevel, 4);
});

test('hospitalFields counts CMS rows', () => {
	const f = hospitalFields([
		{ facility_name: 'ST  DAVIDS MEDICAL CENTER', hospital_type: 'Acute Care Hospitals', emergency_services: 'Yes', hospital_overall_rating: '4' },
		{ facility_name: 'X', hospital_type: 'Acute Care Hospitals', emergency_services: 'No', hospital_overall_rating: 'Not Available' },
		{ facility_name: 'DELL CHILDRENS', hospital_type: 'Childrens', emergency_services: 'Yes', hospital_overall_rating: '3' },
	]);
	assert.deepEqual(f, {
		hospitals: 3,
		emergencyHospitals: 1,
		childrensHospitals: 1,
		topRatedHospitals: 1,
		hospitalNames: ['St Davids Medical Center'],
	});
});

test('collegeFields keeps active degree-granting colleges', () => {
	const f = collegeFields([
		{ inst_name: 'Big U', degree_granting: 1, currently_active_ipeds: 1, institution_level: 4, inst_size: 5 },
		{ inst_name: 'Small C', degree_granting: 1, currently_active_ipeds: 1, institution_level: 2, inst_size: 1 },
		{ inst_name: 'Closed', degree_granting: 1, currently_active_ipeds: 0, institution_level: 4, inst_size: 5 },
	]);
	assert.deepEqual(f, { colleges: 2, fourYearColleges: 1, largeUniversities: 1, largeUniversityNames: ['Big U'] });
});

test('profileTags adds hospital and university tags', () => {
	assert.deepEqual(profileTags({ emergencyHospitals: 3, largeUniversities: 1 }), ['major-hospitals', 'university']);
});

test('addSource keeps one entry per source name', () => {
	const sources = {};
	addSource(sources, 'aka', { name: 'Wikidata', url: 'a' });
	addSource(sources, 'aka', { name: 'hand', url: 'b' });
	addSource(sources, 'aka', { name: 'Wikidata', url: 'a' });
	assert.deepEqual(sources.aka.map((s) => s.name), ['Wikidata', 'hand']);
});

test('major-metro uses the metro population, international needs 3+ sister cities', () => {
	assert.deepEqual(profileTags({ population: 979539, metroPopulation: 2426592, sisterCities: 10 }), [
		'major-metro',
		'international',
	]);
	assert.deepEqual(profileTags({ population: 979539, sisterCities: 2 }), []);
});
