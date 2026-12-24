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
						<FormField
							v-model="form.phone"
							label="Phone"
							type="tel"
							autocomplete="tel"
							:error="errors.phone"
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
				</section>
				<section ref="passwordEl" aria-labelledby="accountPassword">
					<h2 id="accountPassword" class="f4 text-bold">Change password</h2>
					<form class="form account-form" novalidate @submit.prevent="changePassword">
						<input
							type="email"
							name="username"
							autocomplete="username"
							:value="profile?.email ?? ''"
							hidden
							readonly
						/>
						<FormField
							v-model="oldPassword"
							label="Current password"
							type="password"
							autocomplete="current-password"
							:error="errors.oldPassword"
						/>
						<FormField
							v-model="newPassword"
							label="New password"
							type="password"
							autocomplete="new-password"
							:error="errors.password"
						/>
						<p v-if="passwordError" class="form-error" role="alert">{{ passwordError }}</p>
						<p v-if="passwordNote" role="status">{{ passwordNote }}</p>
						<button
							type="submit"
							class="btn default"
							:class="{ loading: passwordBusy }"
							:disabled="passwordBusy"
						>
							Change password
						</button>
					</form>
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
import type { ArticleUiModel } from '../components/articleModel';
import { mapPropertyToArticle } from '../../../helpers/article';
import { isPassword, isPhoneNumber } from '../../../helpers/validate';
import type { Profile } from '../../../helpers/types/user';
import { useAccountStore, usePropertyStore } from '../store';
import { getResult, postJson } from '../utils/fetchJson';
import FormField from './FormField.vue';
import PageFooter from './PageFooter.vue';
import { usePageHeader } from './usePageHeader';
import {
	ERROR_TEXT,
	FIELD_TEXT,
	failed,
	fieldErrors,
	focusError,
	phoneDigits,
	type FieldErrors,
} from './formText';

const store = usePropertyStore();
const account = useAccountStore();
const header = usePageHeader();

const profile = ref<Profile | null>(null);
const profileState = ref<'idle' | 'saving' | 'error'>('idle');
const profileError = ref('');
const profileNote = ref('');
const form = reactive({ firstName: '', lastName: '', phone: '' });
const errors = ref<FieldErrors>({});
const oldPassword = ref('');
const newPassword = ref('');
const passwordBusy = ref(false);
const passwordError = ref('');
const passwordNote = ref('');
const searchesFailed = ref(false);
const profileEl = ref<HTMLElement | null>(null);
const passwordEl = ref<HTMLElement | null>(null);

/** Favorites still hearted; a home without a listing keeps its card so it can be removed. */
const cards = computed<ArticleUiModel[]>(() =>
	account.favorites
		.filter((item) => account.favoriteIds.includes(item.propertyId))
		.map((item) =>
			item.listing
				? (mapPropertyToArticle(item.listing) as ArticleUiModel)
				: { id: item.propertyId, title: 'This home is no longer listed' },
		),
);

function fill(next: Profile) {
	profile.value = next;
	form.firstName = next.firstName ?? '';
	form.lastName = next.lastName ?? '';
	form.phone = next.phone ?? '';
}

async function loadProfile() {
	profileState.value = 'idle';
	profileError.value = '';
	const result = await getResult<{ profile: Profile }>('/api/profile/get');
	if (result.ok) {
		fill(result.data.profile);
		return;
	}
	if (account.expired(result.error, loadProfile)) return;
	profileState.value = 'error';
	profileError.value = ERROR_TEXT[result.error.code];
}

async function loadSearches() {
	searchesFailed.value = false;
	searchesFailed.value = !(await account.loadSearches());
}

async function saveProfile() {
	const next = {
		firstName: form.firstName.trim(),
		lastName: form.lastName.trim(),
		phone: phoneDigits(form.phone),
	};
	profileError.value = '';
	profileNote.value = '';
	errors.value = failed({
		phone: !!next.phone && !isPhoneNumber(next.phone) && FIELD_TEXT.phone,
	});
	if (Object.keys(errors.value).length) return void focusError(profileEl.value);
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
	const result = await postJson<{ profile: Profile }>('/api/profile/save', changes);
	profileState.value = 'idle';
	if (result.ok) {
		fill(result.data.profile);
		if (changes.firstName && store.user) store.user = { firstName: changes.firstName };
		profileNote.value = 'Saved.';
		return;
	}
	if (account.expired(result.error, loadProfile)) return;
	errors.value = fieldErrors(result.error.fields);
	profileError.value = ERROR_TEXT[result.error.code];
	void focusError(profileEl.value);
}

async function changePassword() {
	passwordError.value = '';
	passwordNote.value = '';
	errors.value = failed({
		oldPassword: !oldPassword.value && FIELD_TEXT.required,
		password: !isPassword(newPassword.value) && FIELD_TEXT.password,
	});
	if (Object.keys(errors.value).length) return void focusError(passwordEl.value);
	passwordBusy.value = true;
	const result = await postJson('/api/password/change', {
		oldPassword: oldPassword.value,
		password: newPassword.value,
	});
	passwordBusy.value = false;
	if (result.ok) {
		oldPassword.value = newPassword.value = '';
		passwordNote.value = 'Password changed.';
		return;
	}
	if (account.expired(result.error, () => {})) return;
	errors.value = fieldErrors(result.error.fields);
	passwordError.value = ERROR_TEXT[result.error.code];
	void focusError(passwordEl.value);
}

onMounted(() => {
	if (!store.user) account.openSignIn();
	watch(
		() => !!store.user,
		(signedIn) => {
			if (!signedIn) {
				profile.value = null;
				oldPassword.value = newPassword.value = '';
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
