import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { computed, ref, watch } from 'vue';
import Article from './Article.vue';
import {
	articleMock,
	type ArticleField,
	type ArticleAttr,
	type ArticleUiModel,
} from './articleModel';

type ArticleStoryArgs = {
	title: string;
	href: string;
	path: string;
	id: string;
	img: string;
	fallbackImg: string;
	imgAlt: string;
	imgTag: string;
	fields: ArticleField[];
	attrs: ArticleAttr[];
	className: string;
	toggleStatus: boolean | null;
	toggleStyle: 'heart' | 'star' | 'bookmark';
	slider: boolean;
	model?: ArticleUiModel;
};

const meta = {
	title: 'Components/Article',
	component: Article,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Listing card. Extend: add className "horizontal" for a compact row (image left, about 38% wide; info right), used by the map group list. Each Controls row is one field of the model. The canvas is one article, centered in a frame with a 360px max width.',
			},
		},
	},
	argTypes: {
		model: {
			control: false,
			table: { disable: true },
		},
		title: {
			control: 'text',
			description: 'Address line shown in the card link.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		href: {
			control: 'text',
			description: 'Link href. When set, path is not used.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		path: {
			control: 'text',
			description: 'Link path used when href is empty.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		id: {
			control: 'text',
			description: 'Appended to the link as /detail_<id> when set.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		img: {
			control: 'text',
			description: 'Photo URL. Empty or failed to load uses fallbackImg.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		fallbackImg: {
			control: 'text',
			description: 'Image shown when img is empty or fails to load. Defaults to empty.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		imgAlt: {
			control: 'text',
			description: 'Image alt text.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		imgTag: {
			control: 'text',
			description: 'Caption over the photo.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		fields: {
			control: 'object',
			description: 'Fact rows, rendered in `dl.dict`. Each item has key, value, desc, and className.',
			table: { category: 'props', type: { summary: 'ArticleField[]' } },
		},
		attrs: {
			control: 'object',
			description: 'Status chips, rendered in `.attrs`. Each item has text and className.',
			table: { category: 'props', type: { summary: 'ArticleAttr[]' } },
		},
		className: {
			control: 'text',
			description: 'Extra classes on the card. The article classes stay on the component.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		toggleStatus: {
			control: 'select',
			options: [null, true, false],
			description:
				'null hides the toggle button. true / false shows it filled / outlined. The story flips it on each @toggle.',
			table: { category: 'props', type: { summary: 'boolean | null' } },
		},
		toggleStyle: {
			control: 'inline-radio',
			options: ['heart', 'star', 'bookmark'],
			description: 'Icon of the toggle button.',
			table: { category: 'props', type: { summary: "'heart' | 'star' | 'bookmark'" } },
		},
		slider: {
			control: 'boolean',
			description: 'Load all photos in a slider. Off: only the first photo.',
			table: { category: 'props', type: { summary: 'boolean' } },
		},
	},
} satisfies Meta<ArticleStoryArgs>;

export default meta;
type Story = StoryObj<ArticleStoryArgs>;

export const Default: Story = {
	args: {
		title: articleMock.title,
		href: articleMock.href ?? '',
		path: articleMock.path ?? '',
		id: articleMock.id ?? '',
		img: articleMock.img ?? '',
		fallbackImg: articleMock.fallbackImg ?? '',
		imgAlt: articleMock.imgAlt ?? '',
		imgTag: articleMock.imgTag ?? '',
		fields: articleMock.fields ?? [],
		attrs: articleMock.attrs ?? [],
		className: articleMock.className ?? '',
		toggleStatus: true,
		toggleStyle: 'heart',
		slider: false,
	},
	render: (args) => ({
		components: { Article },
		setup() {
			const model = computed<ArticleUiModel>(() => ({
				title: args.title,
				href: args.href || undefined,
				path: args.path || undefined,
				id: args.id || undefined,
				img: args.img,
				fallbackImg: args.fallbackImg || undefined,
				imgAlt: args.imgAlt,
				imgTag: args.imgTag,
				fields: args.fields,
				attrs: args.attrs,
				className: args.className,
			}));
			const status = ref(args.toggleStatus);
			watch(
				() => args.toggleStatus,
				(value) => {
					status.value = value;
				},
			);
			// @toggle hands back the new status: 1 -> 0 or 0 -> 1
			const onToggle = (next: boolean) => {
				status.value = next;
			};
			return { model, args, status, onToggle };
		},
		template: `<div class="article-frame">
			<Article
				:model="model"
				:toggle-status="status"
				:toggle-style="args.toggleStyle"
				:slider="args.slider"
				@toggle="onToggle"
			/>
		</div>`,
	}),
};

export const Horizontal: Story = {
	...Default,
	args: { ...Default.args, className: 'horizontal', toggleStatus: null },
	parameters: {
		docs: {
			description: {
				story:
					'Modifier `article horizontal` (model `className: "horizontal"`): image left, info right.',
			},
		},
	},
};
