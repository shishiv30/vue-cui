import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, fn } from 'storybook/test';
import { computed, ref } from 'vue';
import Pagination from './Pagination.vue';
import { paginationMock, type PaginationUiModel } from './paginationModel';

type PaginationStoryArgs = PaginationUiModel & {
	change?: (pageIndex: number) => void;
};

const meta = {
	title: 'Components/Pagination',
	component: Pagination,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Page bar built from pageIndex, pageSize and totalCount. maxLinks is how many page numbers show (default 7: 1–6 … last). hrefTemplate is a link pattern; `{0}` becomes the page number. Without it, pages are buttons and emit `change`. One page or none renders nothing.',
			},
		},
	},
	argTypes: {
		pageIndex: {
			control: 'number',
			description: 'Current page, starting at 1.',
		},
		pageSize: {
			control: 'number',
			description: 'Rows on one page.',
		},
		totalCount: {
			control: 'number',
			description: 'Rows across every page.',
		},
		hrefTemplate: {
			control: 'text',
			description: 'Link template. `{0}` is the page number, for example `/search/p-{0}`.',
		},
		maxLinks: {
			control: 'number',
			description: 'Most page numbers shown at once. Default 7.',
		},
	},
} satisfies Meta<PaginationStoryArgs>;

export default meta;
type Story = StoryObj<PaginationStoryArgs>;

export const Default: Story = {
	args: {
		...paginationMock,
		change: fn(),
	},
	render: (args) => ({
		components: { Pagination },
		setup() {
			const pageIndex = ref(args.pageIndex);
			const model = computed<PaginationUiModel>(() => ({
				pageIndex: pageIndex.value,
				pageSize: args.pageSize,
				totalCount: args.totalCount,
				hrefTemplate: args.hrefTemplate,
				maxLinks: args.maxLinks,
			}));
			function onChange(page: number) {
				pageIndex.value = page;
				args.change?.(page);
			}
			return { model, onChange };
		},
		template: '<Pagination :model="model" @change="onChange" />',
	}),
	play: async ({ canvas, args, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: 'Page 2' }));
		await expect(args.change).toHaveBeenCalledWith(2);
		await expect(canvas.getByRole('button', { name: 'Page 2' })).toHaveAttribute(
			'aria-current',
			'page',
		);
	},
};

export const Links: Story = {
	args: {
		pageIndex: 1,
		pageSize: 20,
		totalCount: 540,
		hrefTemplate: '/property/tx/austin/p-{0}',
		maxLinks: 7,
	},
	render: (args) => ({
		components: { Pagination },
		setup() {
			const model = computed<PaginationUiModel>(() => ({
				pageIndex: args.pageIndex,
				pageSize: args.pageSize,
				totalCount: args.totalCount,
				hrefTemplate: args.hrefTemplate,
				maxLinks: args.maxLinks,
			}));
			return { model };
		},
		template: '<Pagination :model="model" />',
	}),
	play: async ({ canvas }) => {
		const page = canvas.getByRole('link', { name: 'Page 6' });
		await expect(page).toHaveAttribute('href', '/property/tx/austin/p-6');
		await expect(canvas.getByRole('link', { name: 'Page 27' })).toHaveAttribute(
			'href',
			'/property/tx/austin/p-27',
		);
	},
};

export const Middle: Story = {
	args: {
		pageIndex: 6,
		pageSize: 20,
		totalCount: 540,
	},
	render: Default.render,
};

export const SinglePage: Story = {
	args: {
		pageIndex: 1,
		pageSize: 20,
		totalCount: 8,
	},
	render: (args) => ({
		components: { Pagination },
		setup() {
			const model = computed(() => ({
				pageIndex: args.pageIndex,
				pageSize: args.pageSize,
				totalCount: args.totalCount,
			}));
			return { model };
		},
		template: '<Pagination :model="model" />',
	}),
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole('navigation')).toBeNull();
	},
};
