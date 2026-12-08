import type { Meta, StoryObj } from '@storybook/vue3-vite';
import Detail from './Detail.vue';
import type { PropertyDetailModel } from './detailModel';

const model: PropertyDetailModel = {
	title: '1200 Sample St',
	subtitle: 'Austin, TX 78745',
	attrs: { items: [{ text: 'Active' }, { text: '3 bd' }, { text: '2 ba' }] },
	paragraph: { text: 'Bright single-story home with a large yard and an updated kitchen.' },
	record: {
		heading: 'Facts',
		items: [
			{ key: 'Year built', value: 1978 },
			{ key: 'Lot', value: '7,405 sqft' },
		],
	},
};

const meta = {
	title: 'Components/Detail',
	component: Detail,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Listing body: title, attrs, photos, description, facts, open houses, history, then schools, places, market and nearby homes from `model`. `closeHref` shows the close control.',
			},
		},
	},
	args: { model },
} satisfies Meta<typeof Detail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
