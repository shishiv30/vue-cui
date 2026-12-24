import { computed } from 'vue';
import { headerMock, type HeaderMenuItem, type HeaderUiModel } from '../components/headerModel';
import { usePropertyStore } from '../store';

/** `#signin` and `#signout` are handled by `SignIn.vue`. */
const SIGNED_OUT: HeaderMenuItem[] = [{ text: 'Sign in', href: '#signin' }];
const SIGNED_IN: HeaderMenuItem[] = [
	{ text: 'Account', href: '/account' },
	{ text: 'Log out', href: '#signout' },
];

/** The header of an app page: the menu plus the signed-in user, from the store (SSR and browser). */
export function usePageHeader(extra: Partial<HeaderUiModel> = {}) {
	const store = usePropertyStore();
	return computed<HeaderUiModel>(() => {
		const model = { ...headerMock, ...extra, user: store.user };
		return { ...model, menu: [...model.menu, ...(store.user ? SIGNED_IN : SIGNED_OUT)] };
	});
}
