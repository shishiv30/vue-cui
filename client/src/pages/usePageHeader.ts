import { computed } from 'vue';
import { headerMock, type HeaderMenuItem, type HeaderUiModel } from '../components/headerModel';
import { usePropertyStore } from '../store';

/** The `signin` and `signout` actions are handled by `SignIn.vue`. */
const SIGNED_OUT: HeaderMenuItem[] = [{ text: 'Sign in', action: 'signin' }];
const USER_MENU: HeaderMenuItem[] = [
	{ text: 'Profile', href: '/account' },
	{ text: 'Log out', action: 'signout' },
];

/** The header of an app page: the menu plus the signed-in user, from the store (SSR and browser). */
export function usePageHeader(extra: Partial<HeaderUiModel> = {}) {
	const store = usePropertyStore();
	return computed<HeaderUiModel>(() => {
		const model = { ...headerMock, ...extra, user: store.user };
		return store.user
			? { ...model, userMenu: USER_MENU }
			: { ...model, menu: [...model.menu, ...SIGNED_OUT] };
	});
}
