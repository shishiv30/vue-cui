export interface HeaderMenuItem {
	text: string;
	/** Where the item goes. An item with `action` needs none. */
	href?: string;
	/** Makes the item a button: the header closes its menu and emits `action.header`. */
	action?: string;
	children?: HeaderMenuItem[];
}

export interface HeaderSearch {
	inputId: string;
	placeholder: string;
	/** Geo API used by `v-autocomplete`; called as GET `url?text=…&type=…`. */
	url: string;
	/** Geo type to search, for example `city`. */
	type: string;
	autocomplete: string;
	autocorrect: string;
	spellcheck: boolean;
	/** Text preset in the box, for example the page's geo. Focus selects it; the user can type over it. */
	value?: string;
	/** Adds a "Save search" bookmark button on the left of the box, which emits `save`. */
	save?: { saved: boolean };
}

/** The signed-in user as the header shows it. */
export interface HeaderUser {
	firstName: string;
}

/** Same shape as `headerData()` in server/page/header.ts. */
export interface HeaderUiModel {
	name: string;
	sticky: 'true' | 'false';
	/** Hide the header on scroll down and show it on scroll up. Default true. */
	autoHide?: boolean;
	className: string;
	search?: HeaderSearch;
	menu: HeaderMenuItem[];
	/** Signed in only. */
	user?: HeaderUser | null;
	/** Items of the signed-in user's dropdown. Without them the circle is not a button. */
	userMenu?: HeaderMenuItem[];
}

export const headerMock: HeaderUiModel = {
	name: 'Header',
	sticky: 'true',
	className: 'default',
	search: {
		inputId: 'headerInput',
		placeholder: 'Search for ...',
		url: '/api/geo',
		type: 'city',
		autocomplete: 'off',
		autocorrect: 'off',
		spellcheck: false,
	},
	menu: [
		{ text: 'Home', href: '/' },
		{ text: 'Property', href: '/property' },
		{
			text: 'Document',
			href: '/document',
			children: [
				{ text: 'Geo Demo', href: '/geo' },
				{ text: 'Geo Search', href: '/about/geosearch' },
				{ text: 'Storybook', href: 'https://shishiv30.github.io/vue-cui/' },
				{ text: 'Layout Demo', href: '/layout' },
			],
		},
	],
};
