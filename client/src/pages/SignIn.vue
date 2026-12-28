<template>
	<dialog
		ref="dialogEl"
		class="dialog sign-in"
		:class="`sign-in-${step}`"
		aria-labelledby="signInTitle"
		@click="onBackdrop"
		@close="onClose"
	>
		<div class="dialog-body">
			<button type="button" class="dialog-title-close" aria-label="Close" @click="close">
				<i class="icon-close" aria-hidden="true"></i>
			</button>
			<h2 id="signInTitle" class="f4 text-bold">{{ TITLES[step] }}</h2>
			<form class="form" novalidate :aria-busy="busy" @submit.prevent="submit">
				<p v-if="step === 'auth'" class="form-note">
					{{ email.trim() }}
					<button type="button" class="link" :disabled="busy" @click="go('email')">Change</button>
				</p>
				<div v-if="step === 'auth' && methods.length > 1" :inert="busy || undefined">
					<Radio
						label="Sign in with"
						:data="methods"
						:model-value="method"
						@update:model-value="selectMethod"
					/>
				</div>
				<p v-if="note" class="form-note" role="status">{{ note }}</p>
				<template v-if="step === 'profile'">
					<FormField
						v-model="firstName"
						label="First name (optional)"
						name="firstName"
						autocomplete="given-name"
						:error="errors.firstName"
					/>
					<FormField
						v-model="lastName"
						label="Last name (optional)"
						name="lastName"
						autocomplete="family-name"
						:error="errors.lastName"
					/>
					<FormField
						v-model="phone"
						label="Phone (optional)"
						name="phone"
						type="tel"
						autocomplete="tel"
						:error="errors.phone"
					/>
				</template>
				<FormField
					v-if="step === 'email' || step === 'forgot'"
					v-model="email"
					label="Email"
					name="email"
					type="email"
					autocomplete="email"
					:error="errors.email"
				/>
				<!-- For password managers: which account the password is for. -->
				<input
					v-if="step === 'auth' && method === 'password'"
					type="email"
					autocomplete="username"
					:value="email.trim()"
					readonly
					hidden
				/>
				<FormField
					v-if="hasPasswordField"
					:key="step"
					v-model="password"
					:label="step === 'auth' ? 'Password' : 'New password'"
					name="password"
					type="password"
					:autocomplete="step === 'auth' ? 'current-password' : 'new-password'"
					:error="errors.password"
				/>
				<Passcode
					v-if="hasCodeField"
					v-model="code"
					label="6-digit code"
					:error="errors.code"
					:lock-key="codeLockKey"
					:disabled="busy"
					@resend="resendCode"
				/>
				<p v-if="error" class="form-error" role="alert">{{ error }}</p>
				<button
					v-if="hasAction"
					type="submit"
					class="btn primary"
					:class="{ loading: busy }"
					:disabled="busy"
				>
					{{ ACTIONS[step] }}
				</button>
				<div class="form-links">
					<button
						v-if="step === 'auth' && method === 'password'"
						type="button"
						class="link"
						:disabled="busy"
						@click="go('forgot')"
					>
						Forgot password?
					</button>
					<button
						v-if="step === 'profile' || step === 'phoneCode'"
						type="button"
						class="link"
						:disabled="busy"
						@click="finishProfile"
					>
						Skip
					</button>
					<button
						v-if="step === 'reset' && expired"
						type="button"
						class="link"
						@click="go('forgot')"
					>
						Send a new link
					</button>
					<button
						v-if="BACK.includes(step)"
						type="button"
						class="link"
						:disabled="busy"
						@click="go('email')"
					>
						Back to sign in
					</button>
				</div>
			</form>
		</div>
	</dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { FormEnumOption } from '../components/formEnumOption';
import type { HeaderUser } from '../components/headerModel';
import Passcode from '../components/Passcode.vue';
import Radio from '../components/Radio.vue';
import { isCode, isEmail, isPassword, isPhoneNumber, phoneDigits } from '../../../helpers/validate';
import { showToast } from '../components/toastModel';
import { getReturnPathByUrl } from '../../../helpers/url';
import { useAccountStore, usePropertyStore } from '../store';
import { emit, off, on } from '../utils/event';
import { postJson } from '../utils/fetchJson';
import { clearSendLock, getSendLockSeconds, startSendLock } from '../utils/sendLock';
import type { ResultError } from '../../../helpers/types/result';
import type { CodeChannel, EmailCheck } from '../../../helpers/types/user';
import FormField from './FormField.vue';
import { ERROR_TEXT, FIELD_TEXT, useFormErrors } from './formText';

/**
 * The one sign-in and sign-up dialog of the app (docs/integration/account/design.md). Password,
 * code and link token stay in this component: never in the store, storage, url or tracking.
 */
type Step =
	| 'email'
	| 'auth'
	| 'activate'
	| 'sent'
	| 'forgot'
	| 'setPassword'
	| 'profile'
	| 'phoneCode'
	| 'reset'
	| 'link';
type Method = 'password' | CodeChannel;

const TITLES: Record<Step, string> = {
	email: 'Sign in or create an account',
	auth: 'Sign in',
	activate: 'Your account is not active yet',
	sent: 'Check your email',
	forgot: 'Reset your password',
	setPassword: 'Set your password',
	profile: 'About you',
	phoneCode: 'Enter your code',
	reset: 'Choose a new password',
	link: 'Finish signing in',
};
const ACTIONS: Record<Step, string> = {
	email: 'Next',
	auth: 'Sign in',
	activate: 'Send activation email',
	sent: 'Send again',
	forgot: 'Send reset link',
	setPassword: 'Save password',
	profile: 'Save',
	phoneCode: 'Verify phone',
	reset: 'Save password',
	link: 'Sign in',
};
const BACK: Step[] = ['activate', 'sent', 'forgot', 'setPassword', 'reset', 'link'];

const account = useAccountStore();
const route = useRoute();
const router = useRouter();

const dialogEl = ref<HTMLDialogElement | null>(null);
const step = ref<Step>('email');
const method = ref<Method>('password');
/** The answer of the email check. */
const found = ref<EmailCheck | null>(null);
const email = ref('');
const password = ref('');
const code = ref('');
const firstName = ref('');
const lastName = ref('');
const phone = ref('');
const { errors, error, check, showFailure } = useFormErrors(dialogEl);
const note = ref('');
const busy = ref(false);
/** The emailed link is dead. */
const expired = ref(false);
/** On `sent`: the activation mail can be sent again; a reset mail is asked for anew. */
const canResend = ref(false);
let token = '';
let returnTo = '';
let opener: HTMLElement | null = null;
/** Counts screen changes: an answer for an older screen must not change the new one. */
let screen = 0;
/** Signed in by the activation link, the profile step still open. */
let profileOpen = false;
/** The codes already sent for `sentTo`: choosing a method again sends no new one. */
const sent = new Set<CodeChannel>();
let sentTo = '';

const methods = computed<FormEnumOption[]>(() => {
	const ways = found.value;
	if (!ways) return [];
	const last4 = ways.phoneLast4 ? ` to •••• ${ways.phoneLast4}` : '';
	return [
		...(ways.hasPassword ? [{ value: 'password', text: 'Password' }] : []),
		...(ways.emailVerified ? [{ value: 'email', text: 'Email code' }] : []),
		...(ways.phoneVerified ? [{ value: 'phone', text: `Text code${last4}` }] : []),
	];
});
const hasPasswordField = computed(
	() =>
		(step.value === 'auth' && method.value === 'password') ||
		step.value === 'reset' ||
		(step.value === 'setPassword' && !expired.value),
);
const hasCodeField = computed(
	() => (step.value === 'auth' && method.value !== 'password') || step.value === 'phoneCode',
);
/** The browser never has the full phone of an account: sign-in codes are locked by the email. */
function signInLockKey(by: CodeChannel) {
	const address = email.value.trim().toLowerCase();
	return by === 'email' ? address : `${address}:phone`;
}
const codeLockKey = computed(() =>
	step.value === 'phoneCode'
		? phoneDigits(phone.value)
		: signInLockKey(method.value as CodeChannel),
);
const hasAction = computed(() => {
	if (step.value === 'sent') return canResend.value;
	return !(expired.value && (step.value === 'setPassword' || step.value === 'link'));
});

function clearSecrets() {
	password.value = '';
	code.value = '';
}

function focusFirst() {
	void nextTick(() => {
		const dialog = dialogEl.value;
		const field = dialog?.querySelector<HTMLElement>('.input input');
		(field ?? dialog?.querySelector<HTMLElement>('button[type="submit"], button.link'))?.focus();
	});
}

function go(next: Step) {
	screen++;
	step.value = next;
	errors.value = {};
	error.value = '';
	note.value = '';
	expired.value = false;
	clearSecrets();
	focusFirst();
}

function showSent(resend: boolean) {
	go('sent');
	canResend.value = resend;
	note.value = resend
		? `We sent a link to ${email.value.trim()}. Open it to set your password.`
		: 'If that email has an account, we sent a reset link.';
}

function open(first: Step) {
	const dialog = dialogEl.value;
	if (!dialog) return;
	if (!dialog.open) {
		opener = document.activeElement as HTMLElement | null;
		dialog.showModal();
	}
	go(first);
}

function close() {
	dialogEl.value?.close();
}

/** A click on the backdrop lands on the dialog itself. */
function onBackdrop(event: MouseEvent) {
	if (event.target === dialogEl.value) close();
}

/** Also Esc. */
function onClose() {
	screen++;
	clearSecrets();
	token = '';
	if (profileOpen) finishProfile();
	else account.closeSignIn();
	if (opener?.isConnected) opener.focus();
}

watch(
	() => account.signInOpen,
	(wanted) => {
		if (wanted && !dialogEl.value?.open) open('email');
		else if (!wanted && dialogEl.value?.open) close();
	},
);

function fail(failure: ResultError) {
	// Not a failure to show: the account waits for its email.
	if (failure.code === 'not_activated') return go('activate');
	showFailure(failure);
	if (step.value !== 'link') return;
	note.value = '';
	if (failure.code !== 'code_expired') return;
	// A dead link cannot be tried again: what is left is "Back to sign in".
	expired.value = true;
	error.value = 'That link did not work. Sign in with your email.';
	focusFirst();
}

const emailCheck = () => !isEmail(email.value.trim()) && FIELD_TEXT.email;
const newPasswordCheck = () => !isPassword(password.value) && FIELD_TEXT.password;

/** One POST at a time. `stale`: the screen changed while it ran. */
async function post<T>(url: string, body: unknown) {
	const at = screen;
	busy.value = true;
	const result = await postJson<T>(url, body);
	busy.value = false;
	return { result, stale: at !== screen };
}

/** `post` for one screen: `null` when it failed (given to `onFail`) or came too late. */
async function call<T>(url: string, body: unknown, onFail: (failure: ResultError) => void = fail) {
	const { result, stale } = await post<T>(url, body);
	if (stale) return null;
	if (result.ok) return result.data;
	onFail(result.error);
	return null;
}

function track(event: 'sign_in' | 'sign_up', by: string) {
	emit('track', { component: 'account', event, data: { method: by } });
}

/** One code send. A send starts the lock, and so does the service's own wait (another device). */
async function sendLocked(url: string, body: unknown, lockKey: string) {
	const { result, stale } = await post(url, body);
	if (result.ok || result.error.code === 'too_many') startSendLock(lockKey);
	return { result, stale };
}

/** `lockKey`: of the code used here, which must not be offered again. */
async function signInWith(url: string, body: unknown, by: string, lockKey?: string) {
	const { result, stale } = await post<{ user: HeaderUser }>(url, body);
	// Signed in on the server, whatever the screen shows by now.
	if (result.ok && result.data.user) {
		if (lockKey) clearSendLock(lockKey);
		clearSecrets();
		sent.clear();
		track('sign_in', by);
		account.signedIn(result.data.user);
	} else if (!result.ok && !stale) fail(result.error);
}

async function searchAccount() {
	const address = email.value.trim();
	const data = await call<EmailCheck>('/api/user/email/check', { email: address });
	if (!data || address !== email.value.trim()) return;
	if (sentTo !== address.toLowerCase()) {
		sent.clear();
		sentTo = address.toLowerCase();
	}
	found.value = data;
	if (!data.exists) return createAccount(address);
	const first = methods.value[0]?.value;
	if (!first) return go('activate');
	go('auth');
	void selectMethod(first);
}

const codeNote = (by: CodeChannel) =>
	by === 'email'
		? `We emailed a code to ${email.value.trim()}.`
		: 'We texted a code to your phone.';

async function sendCode(by: CodeChannel) {
	sent.add(by);
	note.value = '';
	error.value = '';
	const body = { email: email.value.trim() };
	const { result, stale } = await sendLocked(`/api/user/otp/${by}`, body, signInLockKey(by));
	// Not sent: choosing the method again tries again.
	if (!result.ok) sent.delete(by);
	if (stale) return;
	if (result.ok) note.value = codeNote(by);
	else fail(result.error);
}

function resendCode() {
	if (method.value !== 'password') void sendCode(method.value);
}

async function selectMethod(next: string) {
	const onRadio = (document.activeElement as HTMLInputElement | null)?.type === 'radio';
	method.value = next as Method;
	errors.value = {};
	error.value = '';
	note.value = '';
	clearSecrets();
	if (method.value === 'password') return;
	if (sent.has(method.value)) {
		note.value = codeNote(method.value);
		return;
	}
	if (getSendLockSeconds(signInLockKey(method.value))) {
		note.value = `A code was already sent. Check your ${method.value === 'email' ? 'email' : 'phone'}.`;
		return;
	}
	await sendCode(method.value);
	// The radio lost the focus while it could not be used.
	if (!onRadio || step.value !== 'auth') return;
	await nextTick();
	dialogEl.value?.querySelector<HTMLElement>('input[type="radio"]:checked')?.focus();
}

async function resendActivation() {
	if (!(await call('/api/user/activation/send', {}))) return false;
	error.value = '';
	return true;
}

/** No account for the email: create it, without a question. Its mail sets the password. */
async function createAccount(address: string) {
	const { result, stale } = await post('/api/user/signup', { email: address });
	// Created on the server, whatever the screen shows by now.
	if (result.ok) track('sign_up', 'email');
	if (stale || address !== email.value.trim()) return;
	// `already_exists` stays here too: the check said no, so asking it again could loop.
	if (result.ok) showSent(true);
	else showFailure(result.error);
}

/** The activation link: the password activates the account and signs in. */
async function setPassword() {
	const { result, stale } = await post<{ user: HeaderUser }>('/api/user/activate', {
		token,
		password: password.value,
	});
	if (result.ok) {
		if (!result.data.user) return;
		token = '';
		sent.clear();
		profileOpen = true;
		account.startSession(result.data.user);
		track('sign_in', 'link');
		showToast('Account activated');
		// Closed meanwhile: nothing more to ask.
		if (stale) finishProfile();
		else {
			// The service made this name from the email.
			firstName.value = usePropertyStore().user?.firstName ?? '';
			go('profile');
		}
		return;
	}
	if (stale) return;
	const failure = result.error;
	if (failure.code === 'not_activated') {
		go('activate');
		note.value = 'That activation link did not work.';
		return;
	}
	if (failure.code === 'too_many' || failure.code === 'invalid_input') return showFailure(failure);
	expired.value = failure.code === 'code_expired';
	clearSecrets();
	error.value = expired.value
		? 'That link did not work.'
		: 'We could not sign you in. If your password was saved, sign in with it.';
}

/** A failure of the signed-in steps after activation. */
function profileFail(failure: ResultError) {
	if (failure.code !== 'login_required') return showFailure(failure);
	profileOpen = false;
	usePropertyStore().user = null;
	go('email');
	note.value = ERROR_TEXT.login_required;
}

async function saveProfile() {
	const digits = phoneDigits(phone.value);
	if (!check({ phone: !!digits && !isPhoneNumber(digits) && FIELD_TEXT.phone })) return;
	const typed = firstName.value.trim();
	// Unchanged: nothing to save.
	const first = typed === usePropertyStore().user?.firstName ? '' : typed;
	const last = lastName.value.trim();
	if (first || last) {
		const { result, stale } = await post('/api/profile/save', {
			...(first && { firstName: first }),
			...(last && { lastName: last }),
		});
		// The header shows the saved name, even when the dialog is closed by now.
		if (result.ok && first) usePropertyStore().user = { firstName: first };
		if (stale) return;
		if (!result.ok) return profileFail(result.error);
	}
	if (digits) await sendPhone();
	else finishProfile();
}

function showPhoneCode(text: string) {
	go('phoneCode');
	note.value = text;
}

async function sendPhone() {
	const digits = phoneDigits(phone.value);
	const masked = `•••• ${digits.slice(-4)}`;
	if (getSendLockSeconds(digits)) return showPhoneCode(`A code was already sent to ${masked}.`);
	const { result, stale } = await sendLocked('/api/user/phone', { phone: digits }, digits);
	if (stale) return;
	if (!result.ok) return profileFail(result.error);
	showPhoneCode(`We texted a code to ${masked}.`);
}

async function verifyPhone() {
	if (!check({ code: !isCode(code.value) && FIELD_TEXT.code })) return;
	const digits = phoneDigits(phone.value);
	const { result, stale } = await post('/api/user/phone/verify', { code: code.value });
	if (result.ok) clearSendLock(digits);
	if (stale) return;
	if (!result.ok) return profileFail(result.error);
	showToast('Phone saved');
	finishProfile();
}

/** Saved, skipped or closed: run what waited for sign-in and follow the link's `returnUrl`. */
function finishProfile() {
	if (!profileOpen) return;
	profileOpen = false;
	firstName.value = lastName.value = phone.value = '';
	account.finishSignIn();
	close();
	const path = getReturnPathByUrl(returnTo, window.location.origin);
	returnTo = '';
	if (!path) return;
	if (router.resolve(path).matched.length) void router.replace(path);
	else window.location.assign(path);
}

const submits: Record<Step, () => unknown> = {
	email: () => check({ email: emailCheck() }) && searchAccount(),
	auth: () => {
		const address = email.value.trim();
		if (method.value === 'password') {
			return (
				check({ password: !password.value && FIELD_TEXT.required }) &&
				signInWith('/api/user/login', { email: address, password: password.value }, 'password')
			);
		}
		return (
			check({ code: !isCode(code.value) && FIELD_TEXT.code }) &&
			signInWith(
				`/api/user/otp/${method.value}/verify`,
				{ email: address, code: code.value },
				`code_${method.value}`,
				signInLockKey(method.value),
			)
		);
	},
	activate: async () => {
		if (await resendActivation()) showSent(true);
	},
	sent: async () => {
		if (await resendActivation()) note.value = 'We sent the email again. Check your inbox.';
	},
	forgot: async () => {
		if (!check({ email: emailCheck() })) return;
		const body = { email: email.value.trim() };
		if (await call('/api/user/password/forgot', body)) showSent(false);
	},
	setPassword: () => check({ password: newPasswordCheck() }) && setPassword(),
	profile: saveProfile,
	phoneCode: verifyPhone,
	reset: async () => {
		if (!check({ password: newPasswordCheck() })) return;
		const body = { token, password: password.value };
		const done = await call('/api/user/password/reset', body, (failure) => {
			fail(failure);
			if (failure.code !== 'code_expired') return;
			expired.value = true;
			error.value = 'That link did not work, or this is your current password.';
		});
		if (!done) return;
		token = '';
		if (usePropertyStore().user) {
			close();
			showToast('Password saved');
			return;
		}
		go('email');
		note.value = 'Password saved. Sign in.';
	},
	link: () => {
		error.value = '';
		note.value = 'Signing you in...';
		return signInWith('/api/user/otp/email/link', { token }, 'link');
	},
};

function submit() {
	if (!busy.value) void submits[step.value]();
}

/** The sixth digit sends the code. */
watch(code, (value) => {
	if (hasCodeField.value && isCode(value)) submit();
});

/** The header's `signin` and `signout` items. */
function onHeaderAction(_header: unknown, action: string) {
	if (action === 'signin') {
		account.openSignIn();
		return;
	}
	if (action !== 'signout') return;
	void account.signOut().then((done) => {
		if (done && route.path === '/account') void router.push('/');
	});
}

/**
 * An email link on any page: `?token=` signs in, `?reset=` and `?active=` set a password
 * (then `returnUrl`). Gone from the url at once. A sign-in link is sent at once when nobody is
 * signed in; otherwise, like a password link, only when the user submits, so that a link from
 * someone else cannot switch the account unseen.
 */
function openFromLink() {
	const hash = new URLSearchParams(window.location.hash.slice(1));
	const read = (name: string) => hash.get(name) ?? String(route.query[name] ?? '');
	const reset = read('reset');
	const signIn = read('token');
	const active = read('active');
	const linkToken = reset || signIn || active;
	if (!linkToken) return;
	const query = { ...route.query };
	delete query.token;
	delete query.reset;
	delete query.active;
	const next = reset ? 'reset' : signIn ? 'link' : 'setPassword';
	if (next === 'setPassword') {
		returnTo = read('returnUrl');
		delete query.returnUrl;
	} else if (hash.has('returnUrl')) {
		// Only activation follows it: for the others it stays in the url.
		query.returnUrl = hash.get('returnUrl')!;
	}
	void router.replace({ path: route.path, query, hash: '' });
	account.signInOpen = true;
	open(next);
	token = linkToken;
	if (next === 'link' && !usePropertyStore().user) submit();
}

onMounted(() => {
	on('action.header', onHeaderAction);
	openFromLink();
	// A page asked while this dialog was not in the DOM yet (the account page).
	if (account.signInOpen && !dialogEl.value?.open) open('email');
});
onBeforeUnmount(() => off('action.header'));
</script>
