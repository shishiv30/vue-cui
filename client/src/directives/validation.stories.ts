import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import validation from './validation';

const meta = {
	title: 'Directives/Validation',
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component: [
					'## Input',
					'',
					'| Slot | What you provide |',
					'| --- | --- |',
					'| Value | Pipe-separated rules: `required`, `email`, `phone`, `zipcode`, `price`, `password` (8+ characters), `code` (6 digits). |',
					'| Markup | Put `v-validation` on the `input`, `textarea`, or `select`. ' +
						'Error and success classes land on the closest `.input`, `.checkbox`, ' +
						'`.radio`, `.textarea`, or `.selectbox`. |',
				].join('\n'),
			},
		},
	},
} satisfies Meta;

export default meta;
type Story = StoryObj;

export const Default: Story = {
	render: () => ({
		directives: { validation },
		template: `
<section class="section large">
	<div class="panel fixed fixed-max-xs grid grid-xs-1">
		<h2 class="f3">Validation</h2>
		<div>
			<label for="txtReq">Name (Required)</label>
			<div class="input">
				<input id="txtReq" name="username" placeholder="name" v-validation="'required'" />
			</div>
		</div>
		<div>
			<label for="txtMail">Mail</label>
			<div class="input">
				<input id="txtMail" name="email" placeholder="email" v-validation="'email'" />
			</div>
		</div>
		<div>
			<label for="txtPassword">Password</label>
			<div class="input">
				<input id="txtPassword" type="password" placeholder="password" v-validation="'password'" />
			</div>
		</div>
		<div>
			<label for="txtCode">Code</label>
			<div class="input">
				<input id="txtCode" autocomplete="one-time-code" placeholder="code" v-validation="'code'" />
			</div>
		</div>
	</div>
</section>
		`,
	}),
	play: async ({ canvas, userEvent }) => {
		const name = canvas.getByPlaceholderText('name');
		await userEvent.click(name);
		await userEvent.tab();
		name.dispatchEvent(new Event('change', { bubbles: true }));
		await expect(name.parentElement).toHaveClass('has-error');
		await expect(name).toHaveAttribute('aria-invalid', 'true');
		for (const [field, bad, good] of [
			['password', 'short', 'long enough'],
			['code', '12ab', '123456'],
		]) {
			const input = canvas.getByPlaceholderText(field);
			await userEvent.type(input, bad);
			await userEvent.tab();
			await expect(input.parentElement).toHaveClass('has-error');
			await userEvent.clear(input);
			await userEvent.type(input, good);
			await userEvent.tab();
			await expect(input.parentElement).toHaveClass('has-success');
		}
	},
};
