import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, fn, waitFor } from 'storybook/test';
import { ref, watch } from 'vue';
import Passcode from './Passcode.vue';
import { clearSendLock, startSendLock } from '../utils/sendLock';

type PasscodeStoryArgs = {
	modelValue: string;
	label: string;
	error?: string;
	lockKey?: string;
	disabled: boolean;
	onResend: () => void;
};

const FREE_KEY = 'story-free';
const LOCKED_KEY = 'story-locked';

const meta = {
	title: 'Components/Passcode',
	component: Passcode,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'A 6-digit code field: one input over six cells, so paste, SMS autofill and screen readers work. ' +
					'v-model is the digits. With `lockKey` (phone number or email) it shows "Send again", locked for 60 s ' +
					'after `startSendLock(lockKey)`, across tabs and reloads. The component never starts the lock: call ' +
					'`startSendLock` after a successful send. New component: no existing one takes a fixed-length code.',
			},
		},
	},
	argTypes: {
		modelValue: {
			control: 'text',
			description: 'The digits typed, at most 6 (v-model).',
			table: { category: 'props', type: { summary: 'string' } },
		},
		label: {
			control: 'text',
			description: "Field label. Default '6-digit code'.",
			table: { category: 'props', type: { summary: 'string' } },
		},
		error: {
			control: 'text',
			description: 'Error shown under the field.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		lockKey: {
			control: 'text',
			description: 'Who the code went to. Set it to show "Send again".',
			table: { category: 'props', type: { summary: 'string' } },
		},
		disabled: {
			control: 'boolean',
			description: 'Disables "Send again" only.',
			table: { category: 'props', type: { summary: 'boolean' } },
		},
		onResend: {
			description: '"Send again" was pressed while unlocked.',
			table: { category: 'events' },
		},
	},
	args: {
		modelValue: '',
		label: '6-digit code',
		error: '',
		lockKey: '',
		disabled: false,
		onResend: fn(),
	},
	beforeEach: () => {
		clearSendLock(FREE_KEY);
		return () => clearSendLock(LOCKED_KEY);
	},
	render: (args) => ({
		components: { Passcode },
		setup() {
			const code = ref(args.modelValue);
			watch(
				() => args.modelValue,
				(value) => (code.value = value),
			);
			return { args, code };
		},
		template: `<Passcode v-model="code" :label="args.label" :error="args.error"
			:lock-key="args.lockKey" :disabled="args.disabled" @resend="args.onResend" />`,
	}),
} satisfies Meta<PasscodeStoryArgs>;

export default meta;
type Story = StoryObj<PasscodeStoryArgs>;

export const Default: Story = {
	play: async ({ canvas, userEvent }) => {
		const input = canvas.getByLabelText('6-digit code');
		await userEvent.type(input, '12a-3');
		await expect(input).toHaveValue('123');
		await userEvent.clear(input);
		await userEvent.click(input);
		await userEvent.paste('123 456');
		await expect(input).toHaveValue('123456');
		// a whole code replaces; nothing past six
		await userEvent.paste('65-43-21');
		await expect(input).toHaveValue('654321');
		await userEvent.type(input, '9');
		await expect(input).toHaveValue('654321');
		await expect(canvas.queryByRole('button')).toBeNull();
	},
};

export const Filled: Story = { args: { modelValue: '482913' } };

export const WithError: Story = {
	args: { modelValue: '111111', error: 'That code is not right.' },
	play: async ({ canvas }) => {
		const input = canvas.getByLabelText('6-digit code');
		await expect(input).toHaveAttribute('aria-invalid', 'true');
		await expect(input).toHaveAccessibleDescription('That code is not right.');
		await expect(canvas.getByRole('alert')).toBeVisible();
	},
};

export const SendAgain: Story = {
	args: { lockKey: FREE_KEY },
	play: async ({ args, canvas, userEvent }) => {
		const button = canvas.getByRole('button', { name: 'Send again' });
		await userEvent.click(button);
		await expect(args.onResend).toHaveBeenCalledOnce();
		// the page starts the lock after its send; the next tick shows it
		startSendLock(FREE_KEY);
		await waitFor(() => expect(button).toBeDisabled(), { timeout: 2000 });
		await expect(button).toHaveTextContent(/^Send again in \d+s$/);
		clearSendLock(FREE_KEY);
	},
};

export const Locked: Story = {
	args: { lockKey: LOCKED_KEY },
	beforeEach: () => startSendLock(LOCKED_KEY),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole('button', { name: /Send again in \d+s/ })).toBeDisabled();
	},
};

export const SendDisabled: Story = {
	args: { lockKey: FREE_KEY, disabled: true },
	play: async ({ canvas }) => {
		await expect(canvas.getByRole('button', { name: 'Send again' })).toBeDisabled();
		await expect(canvas.getByLabelText('6-digit code')).toBeEnabled();
	},
};
