import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropOutlierPins } from '../helpers/article.ts';

const card = (id, lat, lng) => ({ id, pin: { lat, lng, price: 1 } });

test('dropOutlierPins: a pin far from the rest loses its pin, the card stays', () => {
	const cards = [
		card('a', 30.27, -97.74),
		card('b', 30.3, -97.7),
		card('c', 30.25, -97.76),
		card('far', 0, 0),
	];
	const out = dropOutlierPins(cards);
	assert.equal(out.length, 4);
	assert.equal(out[3].pin, null);
	assert.deepEqual(
		out.slice(0, 3).map((item) => item.pin),
		cards.slice(0, 3).map((item) => item.pin),
	);
});

test('dropOutlierPins: under 3 pins nothing is dropped', () => {
	const cards = [card('a', 30.27, -97.74), card('far', 0, 0), { id: 'x', pin: null }];
	assert.equal(dropOutlierPins(cards), cards);
});
