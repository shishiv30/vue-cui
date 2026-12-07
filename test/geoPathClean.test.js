import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geoSlug, cleanGeoPath, getCityPath, getCountyPath, getNeighborhoodPath } from '../helpers/geo.js';
import { canonicalPropertyUrl } from '../helpers/routes/propertySpaRoutes.js';

test('geoSlug drops . \' ( ) and folds accents', () => {
	assert.equal(geoSlug('St. Louis'), 'st-louis');
	assert.equal(geoSlug("Prince George's"), 'prince-georges');
	assert.equal(geoSlug('Murray Hill (Manhattan)'), 'murray-hill-manhattan');
	assert.equal(geoSlug('Cañon City'), 'canon-city');
});

test('path builders use clean slugs', () => {
	assert.equal(getCityPath('St. Louis', 'MO'), 'mo/st-louis');
	assert.equal(getCountyPath("Prince George's County", 'MD'), 'md/prince-georges_county');
	assert.equal(getNeighborhoodPath("Hell's Kitchen", 'New York', 'NY'), 'ny/new-york/hells-kitchen_neighborhood');
});

test('cleanGeoPath keeps clean paths and map position', () => {
	assert.equal(cleanGeoPath('tx/austin/@30.2,-97.7'), 'tx/austin/@30.2,-97.7');
	assert.equal(cleanGeoPath('mo/st.-louis_county'), 'mo/st-louis_county');
});

test('old geo URLs redirect to clean paths', () => {
	assert.equal(canonicalPropertyUrl('/property/mo/st.-louis'), '/property/mo/st-louis');
	assert.equal(canonicalPropertyUrl("/property/md/prince-george's_county?x=1"), '/property/md/prince-georges_county?x=1');
	assert.equal(canonicalPropertyUrl('/property/mo/st.%20louis'), '/property/mo/st-louis');
	assert.equal(canonicalPropertyUrl('/property/tx/austin'), '/property/tx/austin');
});
