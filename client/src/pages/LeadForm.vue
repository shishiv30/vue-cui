<template>
	<section ref="rootEl" class="lead-form panel outline" :class="{ done: sent }">
		<h2 class="f4 text-bold">{{ lead.cta.contact }}</h2>
		<p v-if="sent" ref="doneEl" class="form-done" role="status" tabindex="-1">
			Request sent. An agent will contact you.
		</p>
		<form v-else class="form" novalidate :aria-busy="busy" @submit.prevent="submit">
			<FormField v-model="name" label="Name" autocomplete="name" :error="errors.name" />
			<FormField
				v-model="email"
				label="Email"
				type="email"
				autocomplete="email"
				:error="errors.email"
			/>
			<FormField
				v-model="phone"
				label="Phone"
				type="tel"
				autocomplete="tel"
				:error="errors.phone"
			/>
			<p v-if="error" class="form-error" role="alert">{{ error }}</p>
			<button type="submit" class="btn primary" :class="{ loading: busy }" :disabled="busy">
				{{ lead.cta.contact }}
			</button>
			<p class="form-note">{{ lead.consent.text }}</p>
		</form>
	</section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import lead from '../../../data/comps/lead.js';
import { isEmail, isPhoneNumber, phoneDigits } from '../../../helpers/validate';
import { useAccountStore, usePropertyStore } from '../store';
import FormField from './FormField.vue';
import { FIELD_TEXT, useFormErrors } from './formText';

/** Contact request of one listing (docs/integration/apps/lead.md). Mount it keyed by the id. */
const props = defineProps<{ propertyId: string }>();

const store = usePropertyStore();
const account = useAccountStore();
const rootEl = ref<HTMLElement | null>(null);
const doneEl = ref<HTMLElement | null>(null);
const name = ref(store.user?.firstName ?? '');
const email = ref('');
const phone = ref('');
const { errors, error, check, showFailure } = useFormErrors(rootEl);
const sent = computed(() => !!account.leads[props.propertyId]?.sent);
const busy = computed(() => !!account.leads[props.propertyId]?.busy);

watch(
	() => store.user?.firstName,
	(firstName) => {
		name.value ||= firstName ?? '';
	},
);

async function submit() {
	const valid = check({
		name: !name.value.trim() && FIELD_TEXT.required,
		email: !isEmail(email.value.trim()) && FIELD_TEXT.email,
		phone: !isPhoneNumber(phoneDigits(phone.value)) && FIELD_TEXT.phone,
	});
	if (!valid) return;
	const geoPath = store.geoPath && /^[\w/-]+$/.test(store.geoPath) ? store.geoPath : '';
	const result = await account.sendLead(props.propertyId, {
		type: 'contact',
		name: name.value.trim(),
		email: email.value.trim(),
		phone: phoneDigits(phone.value),
		...(geoPath && { geoPath }),
	});
	if (!result) return;
	if (result.ok) {
		await nextTick();
		doneEl.value?.focus();
		return;
	}
	const { fields } = result.error;
	if (fields?.propertyId === 'no_zipcode' || fields?.geoPath === 'no_zipcode') {
		error.value = "We can't take requests for this home yet.";
		return;
	}
	showFailure(result.error);
}
</script>
