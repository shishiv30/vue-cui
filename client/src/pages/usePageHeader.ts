import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { headerMock, type HeaderMenuItem, type HeaderUiModel } from '../components/headerModel';
import { usePropertyStore } from '../store';
import { getCityPath, getLabelByGeo, getPathByGeo } from '../../../helpers/geo';

/** The `signin` and `signout` actions are handled by `SignIn.vue`. */
const SIGNED_OUT: HeaderMenuItem[] = [{ text: 'Sign In', action: 'signin' }];
const USER_MENU: HeaderMenuItem[] = [
	{ text: 'Profile', href: '/account' },
	{ text: 'Log out', action: 'signout' },
];

/** Routes that load the page geo. Elsewhere `store.geo` can be left from the last page. */
const GEO_ROUTES = ['property-search-page', 'property-geo', 'property-trends'];

/** Trends page of a geo, else ''. A state and a county have none; an address or school uses its city. */
function getTrendsHrefByGeo(geo: Record<string, any> | null) {
	if (!geo?.state) return '';
	let path: string | null = null;
	if (['city', 'zipcode', 'neighborhood'].includes(geo.type)) {
		path = getPathByGeo(geo);
	} else if (['address', 'school'].includes(geo.type) && geo.city) {
		path = getCityPath(geo.city, geo.state);
	}
	return path ? `/property/trends/${path}` : '';
}

/** Search box text of the page geo. A school without a known name gets none, not just its state. */
function getSearchTextByGeo(geo: Record<string, any> | null, schoolName?: string) {
	if (!geo?.state) return '';
	if (geo.type !== 'school') return getLabelByGeo(geo);
	const name = geo.schoolName || schoolName;
	return name ? getLabelByGeo({ ...geo, schoolName: name }) : '';
}

/** The header of an app page: the menu plus the signed-in user, from the store (SSR and browser). */
export function usePageHeader(extra: Partial<HeaderUiModel> = {}) {
	const store = usePropertyStore();
	const route = useRoute();
	return computed<HeaderUiModel>(() => {
		const model = { ...headerMock, ...extra, user: store.user };
		const geo = GEO_ROUTES.includes(String(route.name)) ? store.geo : null;
		const poiName = store.poi?.type === 'poi' ? undefined : store.poi?.name;
		const value = getSearchTextByGeo(geo, poiName);
		if (value && model.search) {
			model.search = { ...model.search, value };
		}
		const href = getTrendsHrefByGeo(geo);
		if (href) {
			model.menu = model.menu.map((item) =>
				item.href === '/property' ? { ...item, children: [{ text: 'Geo Trends', href }] } : item,
			);
		}
		return store.user
			? { ...model, userMenu: USER_MENU }
			: { ...model, menu: [...model.menu, ...SIGNED_OUT] };
	});
}
