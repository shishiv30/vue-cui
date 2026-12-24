/** Text the forms show for our error codes (docs/integration/api/errors.md), and field helpers. */
import { nextTick } from 'vue';
import type { ErrorCode } from '../../../helpers/types/result';

export const ERROR_TEXT: Record<ErrorCode, string> = {
	invalid_input: 'Check the fields.',
	code_wrong: 'That code is not right.',
	code_expired: 'This code expired. Send a new one.',
	wrong_login: 'Email or password is not right.',
	login_required: 'Sign in again.',
	not_allowed: "You can't do that.",
	not_found: 'Not found.',
	not_activated: 'Check your email to activate your account.',
	already_exists: 'An account already exists. Sign in instead.',
	use_google: 'This account uses Google sign-in, not ready here yet. Use an email code.',
	conflict: 'This changed somewhere else. Reload and try again.',
	too_many: 'Too many tries. Wait a moment.',
	server_error: 'Something went wrong.',
	unavailable: 'Not available now. Try again soon.',
};

export type FieldErrors = Record<string, string>;

export const FIELD_TEXT = {
	required: 'Required.',
	email: 'Enter an email like name@site.com.',
	phone: 'Enter a 10-digit phone number.',
	password: 'Use at least 8 characters.',
	code: 'Enter the 6 digits.',
	invalid: 'Check this field.',
};

/** A US number as typed -> its digits, without a leading 1. */
export const phoneDigits = (value: string) =>
	value.replace(/[\s().+-]/g, '').replace(/^1(?=\d{10}$)/, '');

/** The API's `fields` as the text under each field. */
export const fieldErrors = (fields: Record<string, string> = {}): FieldErrors =>
	Object.fromEntries(Object.keys(fields).map((name) => [name, FIELD_TEXT.invalid]));

/** Only the failed checks. */
export const failed = (checks: Record<string, string | false>): FieldErrors =>
	Object.fromEntries(Object.entries(checks).filter(([, text]) => text)) as FieldErrors;

/** After the render: focus the first field with an error. */
export async function focusError(root: HTMLElement | null) {
	await nextTick();
	root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
