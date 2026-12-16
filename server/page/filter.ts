// @ts-nocheck
import {
	FILTER_PROPERTY_TYPES,
	FILTER_PROPERTY_STATUSES,
	propertyTypeLabel,
	propertyTypesOfSoa,
} from '../../helpers/filter.js';

const BED_STOPS = ['no_min', 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 'no_max'];
const PRICE_STOPS = [
	'no_min',
	0,
	100000,
	250000,
	500000,
	750000,
	1000000,
	1500000,
	2000000,
	3000000,
	4000000,
	5000000,
	7500000,
	10000000,
	'no_max',
];

const SQFT_STOPS = [
	'no_min',
	500,
	750,
	1000,
	1250,
	1500,
	2000,
	2500,
	3000,
	4000,
	5000,
	7500,
	'no_max',
];
// Lot in sqft (43560 = 1 acre).
const LOT_STOPS = [
	'no_min',
	2000,
	4500,
	6500,
	8000,
	10890,
	21780,
	43560,
	87120,
	217800,
	435600,
	'no_max',
];
const YEAR_STOPS = ['no_min', 1900, 1950, 1970, 1980, 1990, 2000, 2010, 2015, 2020, 2025, 'no_max'];
// Monthly HOA fee.
const HOA_STOPS = ['no_min', 0, 100, 200, 300, 400, 500, 750, 1000, 1500, 2000, 'no_max'];

function stopIndex(stops, value, emptyIndex) {
	if (value === undefined || value === null || value === '') {
		return emptyIndex;
	}
	const exact = stops.findIndex((stop) => stop === value || stop === Number(value));
	if (exact >= 0) {
		return exact;
	}
	let nearest = emptyIndex;
	let distance = Infinity;
	stops.forEach((stop, index) => {
		if (typeof stop !== 'number') {
			return;
		}
		const gap = Math.abs(stop - Number(value));
		if (gap < distance) {
			distance = gap;
			nearest = index;
		}
	});
	return nearest;
}

function rangeField(id, label, stops, minValue, maxValue, format) {
	const minIndex = stopIndex(stops, minValue, 0);
	const maxIndex = Math.max(minIndex, stopIndex(stops, maxValue, stops.length - 1));
	return {
		id,
		type: 'range',
		label,
		format,
		stops: stops.join(','),
		minIndex,
		maxIndex,
		scaleMin: 'no min',
		scaleMax: 'no max',
	};
}

/**
 * Filter fields for the Vue `Filter` component.
 * @param {Record<string, unknown>} [filter] SOA nearby-search fields
 */
export function filterFields(filter = {}) {
	const source = filter && typeof filter === 'object' ? filter : {};
	const selectedTypes = new Set(
		Array.isArray(source.propertyTypes) ? propertyTypesOfSoa(source.propertyTypes) : [],
	);
	const status =
		source.searchPropertyStatus === 'INACTIVE'
			? 'sold'
			: source.searchPropertyStatus === 'FOR_RENT'
				? 'rental'
				: '';
	const offMarket = status === 'sold' || status === 'rental';

	return [
		{
			id: 'propertyStatus',
			type: 'single',
			label: 'Status',
			cols: 1,
			options: FILTER_PROPERTY_STATUSES.map((option) => ({
				name: 'propertyStatus[]',
				value: option.value,
				label: option.label,
				checked: option.value === status,
			})),
		},
		{
			id: 'propertyType',
			type: 'multi',
			label: 'Type',
			cols: 2,
			options: FILTER_PROPERTY_TYPES.map((value) => ({
				name: 'propertyType[]',
				value,
				label: propertyTypeLabel(value),
				checked: selectedTypes.has(value),
			})),
		},
		{ ...rangeField('bed', 'Bed', BED_STOPS, source.minBed, source.maxBed, 'count'), ranger: 5 },
		{
			...rangeField('bath', 'Bath', BED_STOPS, source.minBath, source.maxBath, 'count'),
			ranger: 5,
		},
		rangeField('price', 'Price', PRICE_STOPS, source.minPrice, source.maxPrice, 'price'),
		{
			id: 'tags',
			type: 'tags',
			label: 'Tags',
			cols: 2,
			options: [
				{
					name: 'photo',
					value: 'true',
					label: 'Photo',
					checked: source.hasPhoto === true,
				},
				{
					name: 'construction',
					value: 'true',
					label: 'New construction',
					checked: !offMarket && source.isNewConstruction === true,
					disabled: offMarket,
				},
				{
					name: 'openhouse',
					value: 'true',
					label: 'Open house',
					checked: !offMarket && source.isOpenHousesOnly === true,
					disabled: offMarket,
				},
			],
		},
		rangeField('sqft', 'Sqft', SQFT_STOPS, source.minSqft, source.maxSqft, 'sqft'),
		rangeField('lot', 'Lot', LOT_STOPS, source.minLot, source.maxLot, 'sqft'),
		rangeField('year', 'Year built', YEAR_STOPS, source.minYear, source.maxYear, 'year'),
		rangeField('hoa', 'HOA', HOA_STOPS, source.minHoa, source.maxHoa, 'price'),
	];
}
