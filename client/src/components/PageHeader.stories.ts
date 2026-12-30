import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, waitFor, within } from 'storybook/test';
import { computed } from 'vue';
import PageHeader from './PageHeader.vue';
import { off, on } from '../utils/event';
import {
	headerMock,
	type HeaderMenuItem,
	type HeaderSearch,
	type HeaderUiModel,
	type HeaderUser,
} from './headerModel';

type HeaderStoryArgs = {
	name: string;
	sticky: 'true' | 'false';
	autoHide: boolean;
	className: string;
	search?: HeaderSearch;
	menu: HeaderMenuItem[];
	user?: HeaderUser | null;
	userMenu?: HeaderMenuItem[];
	model?: HeaderUiModel;
};

/** Sample answers for `/api/geo`, which only the Express app serves. */
const geoSample = [
	{ type: 'city', city: 'Dallas', state: 'TX', path: 'tx/dallas' },
	{ type: 'city', city: 'Glendale', state: 'AZ', path: 'az/glendale' },
	{ type: 'city', city: 'Scottsdale', state: 'AZ', path: 'az/scottsdale' },
	{ type: 'city', city: 'San Diego', state: 'CA', path: 'ca/san-diego' },
	{ type: 'city', city: 'San Jose', state: 'CA', path: 'ca/san-jose' },
	{ type: 'city', city: 'Austin', state: 'TX', path: 'tx/austin' },
];

/** Answers `/api/geo` in Storybook so the header search shows suggestions. */
function mockGeoApi() {
	const realFetch = window.fetch;
	window.fetch = async (input, init) => {
		const url = new URL(String(input), window.location.href);
		if (!url.pathname.endsWith('/api/geo')) {
			return realFetch(input, init);
		}
		const text = (url.searchParams.get('text') || '').toLowerCase();
		const data = geoSample.filter((geo) => geo.city.toLowerCase().includes(text));
		return new Response(JSON.stringify({ code: 200, data }), {
			headers: { 'Content-Type': 'application/json' },
		});
	};
	return () => {
		window.fetch = realFetch;
	};
}

const meta = {
	title: 'Components/PageHeader',
	component: PageHeader,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Site header. Each Controls row is one field of the model. Omit search and the search field is not rendered. ' +
					'`search.value` presets the text (selected on focus); `search.save` adds a "Save search" bookmark button on the left (filled when saved) that emits `save`. ' +
					'The search field uses `v-autocomplete` against `search.url` with `type`; picking a result opens `/property/<geo path>`. ' +
					'In Storybook `/api/geo` answers with a few sample cities (try "dal" or "san"). On phones the list fills the screen below the header.',
			},
		},
	},
	beforeEach: mockGeoApi,
	argTypes: {
		model: {
			control: false,
			table: { disable: true },
		},
		name: {
			control: 'text',
			description: 'Component name from the data builder.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		sticky: {
			control: 'inline-radio',
			options: ['true', 'false'],
			description: "When 'true', the root gets the sticky class.",
			table: { category: 'props', type: { summary: "'true' | 'false'" } },
		},
		autoHide: {
			control: 'boolean',
			description: 'Hide the header on scroll down and show it on scroll up. Default true.',
			table: { category: 'props', type: { summary: 'boolean' } },
		},
		className: {
			control: 'text',
			description: 'Extra classes on the root. The root class header stays on the component.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		search: {
			control: 'object',
			description: 'Search field config. Omit it and the search input is not rendered.',
			table: { category: 'props', type: { summary: 'HeaderSearch' } },
		},
		menu: {
			control: 'object',
			description:
				'Nav items. A children list renders a submenu. An item with `action` is a button: the header closes its menu and emits `action.header` with `[root, action]` on the event bus.',
			table: { category: 'props', type: { summary: 'HeaderMenuItem[]' } },
		},
		user: {
			control: 'object',
			description:
				'Signed-in user; shows a circle with the first letter of the first name. Omit it when signed out.',
			table: { category: 'props', type: { summary: 'HeaderUser | null' } },
		},
		userMenu: {
			control: 'object',
			description:
				'Dropdown of the user circle. Items work like menu items (`href` or `action`). Without it the circle is not a button.',
			table: { category: 'props', type: { summary: 'HeaderMenuItem[]' } },
		},
	},
} satisfies Meta<HeaderStoryArgs>;

export default meta;
type Story = StoryObj<HeaderStoryArgs>;

export const Default: Story = {
	args: {
		name: headerMock.name,
		sticky: headerMock.sticky,
		autoHide: true,
		className: headerMock.className,
		search: headerMock.search,
		menu: headerMock.menu,
	},
	render: (args) => ({
		components: { PageHeader },
		setup() {
			const model = computed<HeaderUiModel>(() => ({
				name: args.name,
				sticky: args.sticky,
				autoHide: args.autoHide,
				className: args.className,
				menu: args.menu,
				...(args.search ? { search: args.search } : {}),
				...(args.user ? { user: args.user } : {}),
				...(args.userMenu ? { userMenu: args.userMenu } : {}),
			}));
			return { model };
		},
		template: '<PageHeader :model="model" />',
	}),
	play: async ({ canvas, userEvent }) => {
		await expect(canvas.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
		await expect(canvas.getByRole('link', { name: 'Document' })).toHaveAttribute(
			'href',
			'/document',
		);
		await expect(canvas.getByRole('link', { name: 'Property' })).toHaveAttribute(
			'href',
			'/property',
		);
		// A submenu link: hidden until its item is hovered or expanded.
		await expect(canvas.getByText('Geo Demo')).toHaveAttribute('href', '/geo');
		const input = canvas.getByRole('combobox');
		await userEvent.click(input);
		await userEvent.type(input, 'dal');
		const list = await within(document.body).findByRole('listbox');
		await waitFor(() => expect(list).toHaveClass('in'));
		await expect(
			within(list)
				.getAllByRole('option')
				.map((o) => o.textContent),
		).toEqual(['Dallas, TX', 'Glendale, AZ', 'Scottsdale, AZ']);
		await expect(list).toHaveClass('header-autocomplete');
		await userEvent.keyboard('{Escape}');
		await expect(list).not.toHaveClass('in');
	},
};

export const SignedIn: Story = {
	args: {
		...Default.args,
		user: { firstName: 'ann' },
		userMenu: [
			{ text: 'Profile', href: '/account' },
			{ text: 'Log out', action: 'signout' },
		],
	},
	render: Default.render,
	play: async ({ canvas, userEvent }) => {
		const button = canvas.getByRole('button', { name: 'Account menu for ann' });
		const wrapper = button.parentElement as HTMLElement;
		await expect(button).toHaveTextContent('A');
		await expect(button).toHaveAttribute('aria-expanded', 'false');

		await userEvent.click(button);
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		await expect(wrapper).toHaveClass('active');
		const profile = await canvas.findByRole('link', { name: 'Profile' });
		await expect(profile).toHaveAttribute('href', '/account');

		await userEvent.tab();
		await expect(profile).toHaveFocus();
		await userEvent.keyboard('{Escape}');
		await expect(wrapper).not.toHaveClass('active');
		await expect(button).toHaveFocus();

		// a second click, an outside click and the focus leaving all close it
		await userEvent.click(button);
		await userEvent.click(button);
		await expect(wrapper).not.toHaveClass('active');
		await userEvent.click(button);
		await userEvent.click(document.body);
		await expect(wrapper).not.toHaveClass('active');
		await userEvent.click(button);
		canvas.getByRole('combobox').focus();
		await waitFor(() => expect(wrapper).not.toHaveClass('active'));

		const sent: unknown[] = [];
		on('action.header', (_root, action) => sent.push(action));
		await userEvent.click(button);
		await userEvent.click(await canvas.findByRole('button', { name: 'Log out' }));
		off('action.header');
		await expect(sent).toEqual(['signout']);
		await expect(wrapper).not.toHaveClass('active');
		await expect(document.body).not.toHaveClass('body-expand-header');
	},
};

export const SignedInNoName: Story = {
	args: { ...Default.args, user: { firstName: '' } },
	render: Default.render,
	play: async ({ canvas }) => {
		const circle = canvas.getByRole('img', { name: 'Signed in' });
		await expect(circle.querySelector('.icon-user')).not.toBeNull();
		await expect(canvas.queryByRole('button', { name: /Account menu/ })).toBeNull();
	},
};

export const ActionItem: Story = {
	args: { ...Default.args, menu: [{ text: 'Open panel', action: 'panel' }] },
	render: Default.render,
	play: async ({ canvas, userEvent }) => {
		const sent: unknown[] = [];
		on('action.header', (_root, action) => sent.push(action));
		await userEvent.click(canvas.getByRole('button', { name: 'Open panel' }));
		off('action.header');
		await expect(sent).toEqual(['panel']);
	},
};

export const GeoSearch: Story = {
	args: {
		...Default.args,
		search: { ...headerMock.search!, value: 'Austin, TX', save: { saved: false } },
	},
	render: Default.render,
	play: async ({ canvas }) => {
		const input = canvas.getByRole('combobox') as HTMLInputElement;
		await expect(input).toHaveValue('Austin, TX');
		// Focus, not click: userEvent places its own caret on click, unlike a browser.
		input.focus();
		await expect(input).toHaveAttribute('aria-expanded', 'false');
		await expect(input.selectionEnd! - input.selectionStart!).toBe(input.value.length);
		const save = canvas.getByRole('button', { name: 'Save search' });
		await expect(save).toHaveAttribute('aria-pressed', 'false');
		// Bookmark before the box, search after it.
		await expect(save.nextElementSibling).toBe(input);
		await expect(input.nextElementSibling).toBe(canvas.getByRole('link', { name: 'Do Search' }));
	},
};

export const GeoSearchSaved: Story = {
	args: {
		...Default.args,
		search: { ...headerMock.search!, value: 'Austin, TX', save: { saved: true } },
	},
	render: Default.render,
};
