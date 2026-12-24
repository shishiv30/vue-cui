import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { computed } from 'vue';
import DatePicker from './DatePicker.vue';
import { datePickerMock, type DatePickerUiModel } from './datePickerModel';

type DatePickerStoryArgs = DatePickerUiModel & {
	change?: (value: string) => void;
};

const meta = {
	title: 'Components/DatePicker',
	component: DatePicker,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Picks one day. A new component: nothing in the library draws a calendar. Dates are `YYYY-MM-DD` text. Keys: arrows move by day and week, Home and End by week ends, PageUp and PageDown by month (with Shift by year), Enter picks, Escape closes. A bottom sheet on phones.',
			},
		},
	},
	argTypes: {
		value: { control: 'text', description: 'Chosen day, `YYYY-MM-DD`.' },
		min: { control: 'text', description: 'First day that can be chosen.' },
		max: { control: 'text', description: 'Last day that can be chosen.' },
		disabledDates: { control: 'object', description: 'Days that cannot be chosen.' },
		weekStart: {
			control: 'inline-radio',
			options: [0, 1],
			description: '0 Sunday (default), 1 Monday.',
		},
		today: { control: 'text', description: 'Day marked as today. Default: local day.' },
		label: { control: 'text', description: 'Text above the control. Default "Date".' },
		placeholder: { control: 'text', description: 'Shown when empty.' },
		name: { control: 'text', description: 'Adds a hidden form field.' },
		disabled: { control: 'boolean', description: 'Turns the control off.' },
		locale: { control: 'text', description: 'Language of names. Default `en-US`.' },
		className: { control: 'text', description: 'Extra class on the root.' },
		change: { table: { category: 'events' } },
	},
	render: (args) => ({
		components: { DatePicker },
		setup() {
			const model = computed<DatePickerUiModel>(() => ({
				value: args.value,
				min: args.min,
				max: args.max,
				disabledDates: args.disabledDates,
				weekStart: args.weekStart,
				today: args.today,
				label: args.label,
				placeholder: args.placeholder,
				name: args.name,
				disabled: args.disabled,
				locale: args.locale,
				className: args.className,
			}));
			return { model, onChange: (value: string) => args.change?.(value) };
		},
		template: '<DatePicker :model="model" @change="onChange" />',
	}),
} satisfies Meta<DatePickerStoryArgs>;

export default meta;
type Story = StoryObj<DatePickerStoryArgs>;

export const Default: Story = {
	args: { ...datePickerMock, change: fn() },
	play: async ({ canvas, args, userEvent }) => {
		const trigger = canvas.getByRole('button', { name: 'Tour date: Dec 23, 2026' });
		await userEvent.click(trigger);
		await expect(canvas.getByRole('button', { name: /December 25, 2026/ })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
		await userEvent.click(canvas.getByRole('button', { name: /December 28, 2026/ }));
		await expect(args.change).toHaveBeenCalledWith('2026-12-28');
		await expect(canvas.queryByRole('dialog')).toBeNull();
		await expect(trigger).toHaveFocus();
	},
};

export const Keyboard: Story = {
	args: { ...datePickerMock, change: fn() },
	play: async ({ canvas, args, userEvent }) => {
		const day = (name: RegExp) => canvas.getByRole('button', { name });
		const focusOn = (name: RegExp) => waitFor(() => expect(day(name)).toHaveFocus());
		await userEvent.tab();
		await userEvent.keyboard('{Enter}');
		await focusOn(/December 23, 2026/);
		await userEvent.keyboard('{ArrowRight}{ArrowDown}');
		await focusOn(/December 31, 2026/);
		await userEvent.keyboard('{Home}');
		await focusOn(/December 27, 2026/);
		await userEvent.keyboard('{PageDown}');
		await focusOn(/January 27, 2027/);
		// Stops at max.
		await userEvent.keyboard('{PageDown}{PageDown}');
		await focusOn(/February 15, 2027/);
		await userEvent.keyboard('{Escape}');
		await expect(canvas.queryByRole('dialog')).toBeNull();
		await userEvent.keyboard('{Enter}{ArrowLeft}{Enter}');
		await expect(args.change).toHaveBeenCalledWith('2026-12-22');
	},
};

export const Empty: Story = {
	args: { label: 'Move-in date', weekStart: 1 },
};

export const Disabled: Story = {
	args: { ...datePickerMock, disabled: true },
};
