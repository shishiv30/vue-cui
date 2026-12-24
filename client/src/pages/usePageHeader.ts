import { computed } from 'vue';
import { headerMock, type HeaderUiModel } from '../components/headerModel';
import { usePropertyStore } from '../store';

/** The header of an app page: the menu plus the signed-in user, from the store (SSR and browser). */
export function usePageHeader(extra: Partial<HeaderUiModel> = {}) {
	const store = usePropertyStore();
	return computed<HeaderUiModel>(() => ({ ...headerMock, ...extra, user: store.user }));
}
