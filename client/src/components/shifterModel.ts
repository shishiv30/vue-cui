/** Markup from `client/src/pages/Document.vue`, options from `client/js/plugins/_shifter.js`. */
export interface ShifterUiModel {
	/**
	 * Scroller children. Strings render as text; any other item renders through the default
	 * slot (`#default="{ item }"`). Objects key by `id`. An empty list renders nothing.
	 */
	items: unknown[];
	/**
	 * How far next/prev move. `data-step` on the plugin.
	 * Greater than 0: that many cards. Otherwise the visible scroller width.
	 */
	step?: number;
	/**
	 * Extra classes on the root. The root class `shifter` stays on the component.
	 * `cards`: items keep their own size and look (no fixed height, padding or shadow).
	 */
	className?: string;
}

export const shifterMock: ShifterUiModel = {
	items: [
		'Item 1',
		'Item 2',
		'Item 3',
		'Item 4',
		'Item 5',
		'Item 6',
		'Item 7',
		'Item 8',
		'Item 9',
		'Item 10',
	],
	step: 1,
	className: '',
};
