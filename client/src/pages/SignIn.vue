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
				<p v-if="note" class="form-note" role="status">{{ note }}</p>
				<template v-if="step === 'signup'">
					<FormField
						v-model="firstName"
						label="First name"
						name="firstName"
						autocomplete="given-name"
						:error="errors.firstName"
					/>
					<FormField
						v-model="lastName"
						label="Last name"
						name="lastName"
						autocomplete="family-name"
						:error="errors.lastName"
					/>
				</template>
				<FormField
					v-if="['email', 'password', 'signup', 'forgot'].includes(step)"
					v-model="email"
					label="Email"
					name="email"
					type="email"
					autocomplete="email"
					:error="errors.email"
				/>
				<FormField
					v-if="step === 'signup'"
					v-model="phone"
					label="Phone (optional)"
					name="phone"
					type="tel"
					autocomplete="tel"
					:error="errors.phone"
				/>
				<FormField
					v-if="step === 'password' || step === 'signup' || step === 'reset'"
					:key="step"
					v-model="password"
					:label="step === 'reset' ? 'New password' : 'Password'"
					name="password"
					type="password"
					:autocomplete="step === 'password' ? 'current-password' : 'new-password'"
					:error="errors.password"
				/>
				<FormField
					v-if="step === 'code'"
					v-model="code"
					label="6-digit code"
					name="code"
					inputmode="numeric"
					maxlength="6"
					autocomplete="one-time-code"
					:error="errors.code"
				/>
				<p v-if="error" class="form-error" role="alert">{{ error }}</p>
				<button
					v-if="step !== 'sent' && step !== 'failed'"
					type="submit"
					class="btn primary"
					:class="{ loading: busy }"
					:disabled="busy"
				>
					{{ ACTIONS[step] }}
				</button>
				<div class="form-links">
					<template v-if="step === 'email'">
						<button type="button" class="link" @click="go('password')">Use a password</button>
						<button type="button" class="link" @click="go('signup')">Create an account</button>
					</template>
					<template v-else-if="step === 'code'">
						<button type="button" class="link" :disabled="busy" @click="sendCode(channel)">
							Send again
						</button>
						<button
							v-if="channel === 'email'"
							type="button"
							class="link"
							:disabled="busy"
							@click="sendCode('phone')"
						>
							Text me a code
						</button>
						<button v-else type="button" class="link" :disabled="busy" @click="sendCode('email')">
							Email me a code
						</button>
						<button type="button" class="link" @click="go('password')">Use a password</button>
					</template>
					<template v-else-if="step === 'password'">
						<button type="button" class="link" @click="go('email')">Email me a code</button>
						<button type="button" class="link" @click="go('forgot')">Forgot password?</button>
					</template>
					<button
						v-if="step === 'reset' && expired"
						type="button"
						class="link"
						@click="go('forgot')"
					>
						Send a new link
					</button>
					<button v-if="BACK.includes(step)" type="button" class="link" @click="go('email')">
						Back to sign in
					</button>
				</div>
			</form>
		</div>
	</dialog>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { HeaderUser } from '../components/headerModel';
import { isCode, isEmail, isPassword, isPhoneNumber } from '../../../helpers/validate';
import { showToast } from '../components/toastModel';
import { getReturnPathByUrl } from '../../../helpers/url';
import { useAccountStore, usePropertyStore } from '../store';
import { emit } from '../utils/event';
import { postJson } from '../utils/fetchJson';
import FormField from './FormField.vue';
import {
	ERROR_TEXT,
	FIELD_TEXT,
	failed,
	fieldErrors,
	focusError,
	phoneDigits,
	type FieldErrors,
} from './formText';

/**
 * The one sign-in dialog of the app (docs/integration/account/design.md). Password, code and link
 * token stay in this component: never in the store, storage, url or tracking.
 */
type Step =
	| 'email'
	| 'code'
	| 'password'
	| 'signup'
	| 'forgot'
	| 'sent'
	| 'reset'
	| 'link'
	| 'activate'
	| 'failed';
type Channel = 'email' | 'phone';

const TITLES: Record<Step, string> = {
	email: 'Sign in',
	code: 'Enter your code',
	password: 'Sign in with a password',
	signup: 'Create an account',
	forgot: 'Reset your password',
	sent: 'Check your email',
	reset: 'Choose a new password',
	link: 'Finish signing in',
	activate: 'Activate your account',
	failed: 'Activation',
};
const ACTIONS: Record<Step, string> = {
	email: 'Continue',
	code: 'Sign in',
	password: 'Sign in',
	signup: 'Create account',
	forgot: 'Send reset link',
	sent: '',
	reset: 'Save password',
	link: 'Sign in',
	activate: 'Send again',
	failed: '',
};
const BACK: Step[] = ['signup', 'forgot', 'sent', 'reset', 'link', 'activate', 'failed'];

const account = useAccountStore();
const route = useRoute();
const router = useRouter();

const dialogEl = ref<HTMLDialogElement | null>(null);
const step = ref<Step>('email');
const channel = ref<Channel>('email');
const email = ref('');
const password = ref('');
const code = ref('');
const firstName = ref('');
const lastName = ref('');
const phone = ref('');
const errors = ref<FieldErrors>({});
const error = ref('');
const note = ref('');
const busy = ref(false);
/** The reset link is too old: a new one is offered. */
const expired = ref(false);
let token = '';
let opener: HTMLElement | null = null;

function clearSecrets() {
	password.value = '';
	code.value = '';
}

function focusFirst() {
	void nextTick(() =>
		dialogEl.value
			?.querySelector<HTMLElement>('input:not([hidden]), button[type="submit"], button.link')
			?.focus(),
	);
}

function go(next: Step) {
	step.value = next;
	errors.value = {};
	error.value = '';
	note.value = next === 'activate' ? ERROR_TEXT.not_activated : '';
	expired.value = false;
	clearSecrets();
	focusFirst();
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
	clearSecrets();
	token = '';
	account.closeSignIn();
	if (opener?.isConnected) opener.focus();
}

watch(
	() => account.signInOpen,
	(wanted) => {
		if (wanted && !dialogEl.value?.open) open('email');
		else if (!wanted && dialogEl.value?.open) close();
	},
);

function fail(result: { code: keyof typeof ERROR_TEXT; fields?: Record<string, string> }) {
	// Not a failure to show: the account waits for its email.
	if (result.code === 'not_activated') return go('activate');
	expired.value = result.code === 'code_expired';
	errors.value = fieldErrors(result.fields);
	error.value = ERROR_TEXT[result.code];
	void focusError(dialogEl.value);
}

/** `false`: a field is wrong, shown under it. */
function check(checks: Record<string, string | false>) {
	errors.value = failed(checks);
	error.value = '';
	if (!Object.keys(errors.value).length) return true;
	void focusError(dialogEl.value);
	return false;
}

const emailCheck = () => !isEmail(email.value.trim()) && FIELD_TEXT.email;
const newPasswordCheck = () => !isPassword(password.value) && FIELD_TEXT.password;

/** One POST at a time; `null` when it failed (already shown). */
async function call<T>(url: string, body: unknown) {
	busy.value = true;
	const result = await postJson<T>(url, body);
	busy.value = false;
	if (result.ok) return result.data;
	fail(result.error);
	return null;
}

async function signInWith(
	url: string,
	body: unknown,
	event: 'sign_in' | 'sign_up',
	method: string,
) {
	const data = await call<{ user: HeaderUser }>(url, body);
	if (!data?.user) return;
	clearSecrets();
	emit('track', { component: 'account', event, data: { method } });
	account.signedIn(data.user);
}

async function sendCode(to: Channel) {
	const address = email.value.trim();
	if (!(await call('/api/code/send', { channel: to, email: address }))) return;
	channel.value = to;
	go('code');
	note.value =
		to === 'email'
			? `If ${address} has an account, we emailed a code.`
			: 'If your account has a phone number, we texted a code.';
}

const submits: Record<Step, () => unknown> = {
	email: () => check({ email: emailCheck() }) && sendCode('email'),
	code: () =>
		check({ code: !isCode(code.value) && FIELD_TEXT.code }) &&
		signInWith(
			'/api/code/verify',
			{ channel: channel.value, email: email.value.trim(), code: code.value },
			'sign_in',
			`code_${channel.value}`,
		),
	password: () =>
		check({ email: emailCheck(), password: !password.value && FIELD_TEXT.required }) &&
		signInWith(
			'/api/login',
			{ email: email.value.trim(), password: password.value },
			'sign_in',
			'password',
		),
	signup: () => {
		const digits = phoneDigits(phone.value);
		return (
			check({
				firstName: !firstName.value.trim() && FIELD_TEXT.required,
				lastName: !lastName.value.trim() && FIELD_TEXT.required,
				email: emailCheck(),
				phone: !!digits && !isPhoneNumber(digits) && FIELD_TEXT.phone,
				password: newPasswordCheck(),
			}) &&
			signInWith(
				'/api/signup',
				{
					email: email.value.trim(),
					password: password.value,
					firstName: firstName.value.trim(),
					lastName: lastName.value.trim(),
					...(digits && { phone: digits }),
				},
				'sign_up',
				'password',
			)
		);
	},
	forgot: async () => {
		if (!check({ email: emailCheck() })) return;
		if (!(await call('/api/password/forgot', { email: email.value.trim() }))) return;
		go('sent');
		note.value = 'If that email has an account, we sent a reset link.';
	},
	sent: () => {},
	reset: async () => {
		if (!check({ password: newPasswordCheck() })) return;
		if (!(await call('/api/password/reset', { token, password: password.value }))) return;
		token = '';
		if (usePropertyStore().user) {
			close();
			showToast('Password saved');
			return;
		}
		go('email');
		note.value = 'Password saved. Sign in.';
	},
	activate: async () => {
		if (!(await call('/api/activation/send', {}))) return;
		error.value = '';
		note.value = 'We sent the email again. Check your inbox.';
	},
	failed: () => {},
	// A click, not a page load: an email scanner must not use the token up.
	link: () => signInWith('/api/code/link', { token }, 'sign_in', 'link'),
};

function submit() {
	if (!busy.value) void submits[step.value]();
}

/** The sixth digit sends the code. */
watch(code, (value) => {
	if (step.value === 'code' && isCode(value)) submit();
});
/** The header's `#signin` and `#signout` links, before the router sees the click. */
function onHeaderLink(event: MouseEvent) {
	const link = (event.target as Element).closest?.('a[href="#signin"], a[href="#signout"]');
	if (!link) return;
	event.preventDefault();
	// The phone menu closes by its overlay.
	document.querySelector<HTMLElement>('.header-overlay')?.click();
	if (link.getAttribute('href') === '#signin') {
		account.openSignIn();
		return;
	}
	void account.signOut().then((done) => {
		if (done && route.path === '/account') void router.push('/');
	});
}

/** An activation link: done at once, by the page's script only. */
async function activate(linkToken: string, returnUrl: string) {
	const result = await postJson('/api/account/activate', { token: linkToken });
	if (result.ok) {
		showToast('Account activated');
		const path = getReturnPathByUrl(returnUrl, window.location.origin);
		if (!path) return;
		if (router.resolve(path).matched.length) void router.replace(path);
		else window.location.assign(path);
		return;
	}
	const known = result.error.code === 'not_activated';
	account.signInOpen = true;
	open(known ? 'activate' : 'failed');
	note.value = '';
	error.value =
		known || result.error.code === 'code_expired'
			? `That activation link did not work.${known ? '' : ' Sign in to get a new one.'}`
			: ERROR_TEXT[result.error.code];
}

/**
 * An email link on any page: `?token=` signs in, `?reset=` sets a password, `?active=`
 * activates (then `returnUrl`). Gone from the url at once.
 */
async function openFromLink() {
	const hash = new URLSearchParams(window.location.hash.slice(1));
	const read = (name: string) => hash.get(name) ?? String(route.query[name] ?? '');
	const reset = read('reset');
	const signIn = read('token');
	const active = read('active');
	const linkToken = reset || signIn || active;
	if (!linkToken) return;
	const returnUrl = read('returnUrl');
	const query = { ...route.query };
	delete query.token;
	delete query.reset;
	delete query.active;
	if (active) delete query.returnUrl;
	const cleaned = router.replace({ path: route.path, query, hash: '' });
	if (!reset && !signIn) {
		await cleaned;
		await activate(active, returnUrl);
		return;
	}
	account.signInOpen = true;
	open(reset ? 'reset' : 'link');
	token = linkToken;
}

onMounted(() => {
	document.addEventListener('click', onHeaderLink, true);
	void openFromLink();
	// A page asked while this dialog was not in the DOM yet (the account page).
	if (account.signInOpen && !dialogEl.value?.open) open('email');
});
onBeforeUnmount(() => document.removeEventListener('click', onHeaderLink, true));
</script>
