import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mapDetailSummary } from '../helpers/article.js';
import { durationText } from '../helpers/datetime.js';

describe('mapDetailSummary', () => {
	test('sold: price, "last sold <date> after <time>", price per sqft', () => {
		const summary = mapDetailSummary({
			listingStatus: { name: 'SOLD' },
			price: 1200000,
			bed: 2,
			bath: 2,
			sqftTotal: 1034,
			onMarketDate: new Date(Date.UTC(2026, 11, 2, 12, 0)),
			soldDate: new Date(Date.UTC(2026, 11, 3, 9, 0)),
		});
		assert.equal(summary.price, '$1,200,000');
		assert.equal(summary.unit, '');
		assert.equal(summary.note, 'last sold 12/03/2026 after 21 hours');
		assert.deepEqual(summary.facts, [
			{ value: '2', label: 'Bed' },
			{ value: '2', label: 'Bath' },
			{ value: '1,034', label: 'Sqft ($1,161/Sqft)' },
		]);
	});

	test('for sale: "<type> for sale <time on market>"', () => {
		const summary = mapDetailSummary({
			listingStatus: { name: 'ACTIVE', displayName: 'Active' },
			listingTypeDisplay: 'House',
			price: 500000,
			onMarketDate: new Date(Date.now() - 7 * 60 * 1000 - 5000),
		});
		assert.equal(summary.note, 'House for sale 7 minutes');
	});

	test('rental: /Mo, no status line, one decimal under $100/Sqft', () => {
		const summary = mapDetailSummary({
			isRental: true,
			listingStatus: { name: 'FOR_RENT' },
			price: 3095,
			bed: 1,
			bath: 1,
			sqftTotal: 825,
		});
		assert.equal(summary.price, '$3,095');
		assert.equal(summary.unit, '/Mo');
		assert.equal(summary.note, '');
		assert.equal(summary.facts[2].label, 'Sqft ($3.8/Sqft)');
	});

	test('no data: -', () => {
		const summary = mapDetailSummary({ listingStatus: { name: 'ACTIVE' } });
		assert.equal(summary.price, '-');
		assert.equal(summary.note, 'House for sale -');
		assert.deepEqual(
			summary.facts.map((fact) => fact.value),
			['-', '-', '-'],
		);
		assert.equal(summary.facts[2].label, 'Sqft');
	});
});

describe('durationText', () => {
	test('plural units, no suffix', () => {
		const start = new Date(Date.UTC(2026, 0, 1, 0, 0));
		const at = (ms) => new Date(start.getTime() + ms);
		assert.equal(durationText(start, at(60 * 1000)), '1 minute');
		assert.equal(durationText(start, at(21 * 3600 * 1000)), '21 hours');
		assert.equal(durationText(start, at(3 * 86400 * 1000)), '3 days');
		assert.equal(durationText(null), '');
	});
});
