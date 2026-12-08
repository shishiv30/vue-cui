import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchHeading, propertyTypeLabel } from '../helpers/filter.ts';
import { matchPropertySpaRoute } from '../helpers/routes/propertySpaRoutes.ts';

test('search heading: type, status, place or poi', () => {
	assert.equal(searchHeading({ place: 'Austin, TX' }), 'Homes for sale in Austin, TX');
	assert.equal(searchHeading({ place: 'Austin, TX', status: 'sold' }), 'Homes sold in Austin, TX');
	assert.equal(
		searchHeading({ place: 'Austin, TX', status: 'rental', propertyTypes: ['CONDO'] }),
		'Condo for rent in Austin, TX',
	);
	assert.equal(
		searchHeading({
			place: 'Texas',
			poi: 'Laurel Mountain Elementary School',
			propertyTypes: ['SINGLE_FAMILY'],
		}),
		'Single Family for sale nearby Laurel Mountain Elementary School',
	);
	assert.equal(
		searchHeading({ place: 'X', propertyTypes: ['CONDO', 'TOWNHOUSE'] }),
		'Homes for sale in X',
	);
	assert.equal(searchHeading({}), null);
	assert.equal(propertyTypeLabel('single_family'), 'Single Family');
});

test('map route accepts a school segment', () => {
	const m = matchPropertySpaRoute('/property/tx/austin/4805887_school/@30.41,-97.78');
	assert.equal(m?.id, 'map');
	assert.equal(m.params.poi, '4805887_school');
	assert.equal(
		matchPropertySpaRoute('/property/tx/austin/sold/@30.41,-97.78')?.params.status,
		'sold',
	);
	assert.equal(matchPropertySpaRoute('/property/tx/austin/4805887_school')?.id, 'geo');
});
