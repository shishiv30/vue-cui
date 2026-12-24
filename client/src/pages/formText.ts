/** Text the forms show for our error codes (docs/integration/api/errors.md), and field helpers. */
import { nextTick, ref, type Ref } from 'vue';
import type { ErrorCode, ResultError } from '../../../helpers/types/result';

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

type FieldErrors = Record<string, string>;

export const FIELD_TEXT = {
	required: 'Required.',
	email: 'Enter an email like name@site.com.',
	phone: 'Enter a 10-digit phone number.',
	number: 'Enter a number.',
	password: 'Use at least 8 characters.',
	code: 'Enter the 6 digits.',
	invalid: 'Check this field.',
};

/**
 * The errors of one form: `errors` under the fields, `error` for the whole form. After either is
 * shown, the first wrong field inside `root` gets the focus.
 */
export function useFormErrors(root: Ref<HTMLElement | null>) {
	const errors = ref<FieldErrors>({});
	const error = ref('');

	async function focusError() {
		await nextTick();
		root.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
	}

	/** `false`: a field is wrong, shown under it. */
	function check(checks: Record<string, string | false>) {
		errors.value = Object.fromEntries(
			Object.entries(checks).filter(([, text]) => text),
		) as FieldErrors;
		error.value = '';
		if (!Object.keys(errors.value).length) return true;
		void focusError();
		return false;
	}

	/** A failed API call: its code as the form's text, its `fields` under the fields. */
	function showFailure({ code, fields = {} }: ResultError) {
		errors.value = Object.fromEntries(
			Object.keys(fields).map((name) => [name, FIELD_TEXT.invalid]),
		);
		error.value = ERROR_TEXT[code];
		void focusError();
	}

	return { errors, error, check, showFailure };
}
