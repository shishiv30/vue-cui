<template>
	<div class="page-account">
		<PageHeader :model="header" />
		<main class="account fixed">
			<h1 class="f2 text-bold">Account</h1>
			<div v-if="!store.user">
				<p>Sign in to see your account.</p>
				<button type="button" class="btn primary" @click="account.openSignIn()">Sign in</button>
			</div>
			<template v-else>
				<section ref="profileEl" aria-labelledby="accountProfile">
					<h2 id="accountProfile" class="f4 text-bold">Profile</h2>
					<p v-if="profileState === 'error'" class="form-error" role="alert">
						{{ profileError }}
						<button type="button" class="link" @click="loadProfile">Try again</button>
					</p>
					<div v-else-if="!profile" class="account-loading skeleton" aria-busy="true"></div>
					<form v-else class="form account-form" novalidate @submit.prevent="saveProfile">
						<p>{{ profile.email }}</p>
						<FormField
							v-model="form.firstName"
							label="First name"
							autocomplete="given-name"
							:error="errors.firstName"
						/>
						<FormField
							v-model="form.lastName"
							label="Last name"
							autocomplete="family-name"
							:error="errors.lastName"
						/>
						<p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p>
						<p v-if="profileNote" role="status">{{ profileNote }}</p>
						<button
							type="submit"
							class="btn primary"
							:class="{ loading: profileState === 'saving' }"
							:disabled="profileState === 'saving'"
						>
							Save profile
						</button>
					</form>
					<form
						v-if="profile && profileState !== 'error'"
						ref="phoneEl"
						class="form account-form"
						novalidate
						@submit.prevent="codeSent ? verifyPhone() : sendPhone()"
					>
						<FormField
							v-model="form.phone"
							label="Phone"
							type="tel"
							autocomplete="tel"
							:error="phoneErrors.phone"
						/>
						<Passcode
							v-if="codeSent"
							v-model="form.code"
							label="6-digit code"
							:error="phoneErrors.code"
							:lock-key="phoneDigits(form.phone)"
							:disabled="phoneBusy"
							@resend="sendPhone"
						/>
						<p v-if="phoneError" class="form-error" role="alert">{{ phoneError }}</p>
						<p v-if="phoneNote" class="form-note" role="status">{{ phoneNote }}</p>
						<button
							type="submit"
							class="btn default"
							:class="{ loading: phoneBusy }"
							:disabled="phoneBusy"
						>
							{{ codeSent ? 'Verify phone' : 'Send code' }}
						</button>
					</form>
				</section>
				<section aria-labelledby="accountPassword">
					<h2 id="accountPassword" class="f4 text-bold">Change password</h2>
					<div class="form account-form">
						<p v-if="passwordError" class="form-error" role="alert">{{ passwordError }}</p>
						<p v-if="passwordNote" role="status">{{ passwordNote }}</p>
						<button
							type="button"
							class="btn default"
							:class="{ loading: passwordBusy }"
							:disabled="passwordBusy"
							@click="changePassword"
						>
							Email me a link to change my password
						</button>
					</div>
				</section>
				<section aria-labelledby="accountFavorites">
					<h2 id="accountFavorites" class="f4 text-bold">Favorites</h2>
					<p v-if="account.favoritesState === 'error'" class="form-error" role="alert">
						We couldn't load your favorites.
						<button type="button" class="link" @click="account.loadFavorites()">Try again</button>
					</p>
					<div
						v-else-if="account.favoritesState !== 'ready' && !cards.length"
						class="account-loading skeleton"
						aria-busy="true"
					></div>
					<p v-else-if="!cards.length">No favorites yet.</p>
					<ul v-else class="account-favorites grid grid-xs-1 grid-sm-2 grid-lg-3">
						<li v-for="card in cards" :key="card.id">
							<Article
								:model="card"
								:toggle-status="true"
								@toggle="account.setFavorite(String(card.id), false)"
							/>
						</li>
					</ul>
				</section>
				<section aria-labelledby="accountSearches">
					<h2 id="accountSearches" class="f4 text-bold">Saved searches</h2>
					<p v-if="searchesFailed" class="form-error" role="alert">
						We couldn't load your searches.
						<button type="button" class="link" @click="loadSearches">Try again</button>
					</p>
					<div
						v-else-if="!account.searches"
						class="account-loading skeleton"
						aria-busy="true"
					></div>
					<p v-else-if="!account.searches.length">No saved searches yet.</p>
					<ul v-else class="account-searches">
						<li v-for="search in account.searches" :key="search.searchId">
							<a v-if="search.url" class="link" :href="search.url">{{
								search.name || 'Saved search'
							}}</a>
							<span v-else>{{ search.name || 'Saved search' }}</span>
							<button
								type="button"
								class="btn default small"
								:aria-label="`Remove ${search.name || 'saved search'}`"
								@click="account.removeSearch(search.searchId)"
							>
								Remove
							</button>
						</li>
					</ul>
				</section>
			</template>
		</main>
		<PageFooter v-if="store.footer" :model="store.footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import Article from '../components/Article.vue';
import PageHeader from '../components/PageHeader.vue';
import Passcode from '../components/Passcode.vue';
import type { ArticleUiModel } from '../components/articleModel';
import { mapPropertyToArticle } from '../../../helpers/article';
import { isCode, isPhoneNumber, phoneDigits } from '../../../helpers/validate';
import type { Profile } from '../../../helpers/types/user';
import { useAccountStore, usePropertyStore } from '../store';
import { getResult, postJson } from '../utils/fetchJson';
import { clearSendLock, getSendLockSeconds, startSendLock } from '../utils/sendLock';
import FormField from './FormField.vue';
import PageFooter from './PageFooter.vue';
import { usePageHeader } from './usePageHeader';
import { ERROR_TEXT, FIELD_TEXT, useFormErrors } from './formText';

const store = usePropertyStore();
const account = useAccountStore();
const header = usePageHeader();

const profile = ref<Profile | null>(null);
const profileState = ref<'idle' | 'saving' | 'error'>('idle');
const profileNote = ref('');
const form = reactive({ firstName: '', lastName: '', phone: '', code: '' });
const codeSent = ref(false);
const phoneBusy = ref(false);
const phoneNote = ref('');
const passwordBusy = ref(false);
const passwordError = ref('');
const passwordNote = ref('');
const searchesFailed = ref(false);
const profileEl = ref<HTMLElement | null>(null);
const { errors, error: profileError, showFailure } = useFormErrors(profileEl);
const phoneEl = ref<HTMLElement | null>(null);
const {
	errors: phoneErrors,
	error: phoneError,
	check: checkPhone,
	showFailure: showPhoneFailure,
} = useFormErrors(phoneEl);

/** Favorites still hearted; a home without a listing keeps its card so it can be removed. */
const cards = computed<ArticleUiModel[]>(() =>
	account.favorites
		.filter((item) => account.favoriteIds.includes(item.propertyId))
		.map((item) =>
			item.listing
				? (mapPropertyToArticle(item.listing) as ArticleUiModel)
				: { id: item.propertyId, title: 'Favorite home', sub: 'Details not available now' },
		),
);

function fill(next: Profile) {
	profile.value = next;
	form.firstName = next.firstName ?? '';
	form.lastName = next.lastName ?? '';
	form.phone = next.phone ?? '';
}

/** Another number than the code went to: ask for a new one. */
watch(
	() => form.phone,
	() => {
		codeSent.value = false;
		form.code = '';
		phoneNote.value = '';
	},
	// At once, so a note set right after a new number stays.
	{ flush: 'sync' },
);

async function loadProfile() {
	profileState.value = 'idle';
	profileError.value = '';
	const result = await account.callSignedIn(
		getResult<{ profile: Profile }>('/api/profile/get'),
		loadProfile,
	);
	if (!result) return;
	if (result.ok) {
		fill(result.data.profile);
		return;
	}
	profileState.value = 'error';
	profileError.value = ERROR_TEXT[result.error.code];
}

async function loadSearches() {
	searchesFailed.value = false;
	searchesFailed.value = !(await account.loadSearches());
}

async function saveProfile() {
	const next = { firstName: form.firstName.trim(), lastName: form.lastName.trim() };
	profileNote.value = '';
	// Changed fields only; the service has no way to clear one.
	const changes = Object.fromEntries(
		Object.entries(next).filter(
			([name, value]) => value && value !== (profile.value?.[name as keyof Profile] ?? ''),
		),
	);
	if (!Object.keys(changes).length) {
		profileNote.value = 'Nothing to save.';
		return;
	}
	profileState.value = 'saving';
	const result = await account.callSignedIn(
		postJson<{ profile: Profile }>('/api/profile/save', changes),
		loadProfile,
	);
	profileState.value = 'idle';
	if (!result) return;
	if (result.ok) {
		// Names only: the phone field may hold a number not verified yet.
		profile.value = result.data.profile;
		form.firstName = result.data.profile.firstName ?? '';
		form.lastName = result.data.profile.lastName ?? '';
		if (changes.firstName && store.user) store.user = { firstName: changes.firstName };
		profileNote.value = 'Saved.';
		return;
	}
	showFailure(result.error);
}

/** The phone changes only by a code texted to the new number. */
async function sendPhone() {
	const digits = phoneDigits(form.phone);
	phoneNote.value = '';
	if (!checkPhone({ phone: !isPhoneNumber(digits) && FIELD_TEXT.phone })) return;
	const masked = `•••• ${digits.slice(-4)}`;
	// Its code is still on the way: ask for it, send nothing.
	if (getSendLockSeconds(digits)) {
		codeSent.value = true;
		phoneNote.value = `A code was already sent to ${masked}.`;
		return;
	}
	phoneBusy.value = true;
	const result = await account.callSignedIn(
		postJson('/api/user/phone', { phone: digits }),
		loadProfile,
	);
	phoneBusy.value = false;
	if (!result) return;
	// The service's own wait (another device) locks too.
	if (result.ok || result.error.code === 'too_many') startSendLock(digits);
	// Another number was typed meanwhile.
	if (digits !== phoneDigits(form.phone)) return;
	if (!result.ok) return showPhoneFailure(result.error);
	codeSent.value = true;
	phoneNote.value = `We texted a code to ${masked}.`;
}

async function verifyPhone() {
	if (!checkPhone({ code: !isCode(form.code) && FIELD_TEXT.code })) return;
	const digits = phoneDigits(form.phone);
	phoneBusy.value = true;
	const result = await account.callSignedIn(
		postJson<{ profile: Profile }>('/api/user/phone/verify', { code: form.code }),
		loadProfile,
	);
	phoneBusy.value = false;
	if (!result) return;
	if (!result.ok) return showPhoneFailure(result.error);
	// A used code is not offered again.
	clearSendLock(digits);
	profile.value = result.data.profile;
	form.phone = result.data.profile.phone ?? '';
	codeSent.value = false;
	form.code = '';
	phoneNote.value = 'Phone saved.';
}

async function changePassword() {
	passwordError.value = '';
	passwordNote.value = '';
	passwordBusy.value = true;
	const result = await account.callSignedIn(postJson('/api/user/password/change'), () => {});
	passwordBusy.value = false;
	if (!result) return;
	if (result.ok) {
		passwordNote.value = 'Sent. Check your email for the link.';
		return;
	}
	passwordError.value = ERROR_TEXT[result.error.code];
}

onMounted(() => {
	if (!store.user) account.openSignIn();
	watch(
		() => !!store.user,
		(signedIn) => {
			if (!signedIn) {
				profile.value = null;
				codeSent.value = false;
				return;
			}
			void loadProfile();
			void account.loadFavorites(true);
			void loadSearches();
		},
		{ immediate: true },
	);
});
</script>
