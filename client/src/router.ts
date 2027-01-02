import {
	createRouter,
	createWebHistory,
	createMemoryHistory,
	type RouterHistory,
} from 'vue-router';
import Home from './pages/Home.vue';
import Property from './pages/Property.vue';
import PropertyTrends from './pages/PropertyTrends.vue';
import PropertySitemap from './pages/PropertySitemap.vue';
import Document from './pages/Document.vue';
import { listingHrefFrom } from '../../helpers/routes/propertySpaRoutes.js';
const GeoCanvas = () => import('./pages/GeoCanvas.vue');
const GeoConsole = () => import('./pages/GeoConsole.vue');
const Workflow = () => import('./pages/Workflow.vue');
const Account = () => import('./pages/Account.vue');
const LayoutDemo = () => import('./pages/LayoutDemo.vue');
const GeoSearchAbout = () => import('./pages/GeoSearchAbout.vue');

export function createPropertyRouter(history: RouterHistory = createWebHistory()) {
	const router = createRouter({
		history,
		routes: [
			{
				path: '/',
				name: 'home',
				component: Home,
			},
			{
				path: '/property',
				name: 'property-sitemap-root',
				component: PropertySitemap,
			},
			{
				path: '/property/sitemap/:state?/:place?',
				name: 'property-sitemap',
				component: PropertySitemap,
			},
			{
				path: '/property/detail/:state/:place/:propertyId',
				redirect: (to) => `/property/detail_${encodeURIComponent(String(to.params.propertyId))}`,
			},
			{
				path: '/property/detail/:propertyId',
				redirect: (to) => `/property/detail_${encodeURIComponent(String(to.params.propertyId))}`,
			},
			{
				path: '/property/search/:geoPath(.*)*',
				name: 'property-search-page',
				component: Property,
			},
			{
				path: '/property/trends/:state/:place(.*)',
				name: 'property-trends',
				component: PropertyTrends,
			},
			{
				path: '/property/:geoPath(.*)*',
				name: 'property-geo',
				component: Property,
			},
			{
				path: '/workflow/:id',
				name: 'workflow',
				component: Workflow,
			},
			{ path: '/account', name: 'account', component: Account },
			{ path: '/layout', name: 'layout', component: LayoutDemo },
			{ path: '/about/geosearch', name: 'about-geosearch', component: GeoSearchAbout },
			{
				path: '/document',
				name: 'document',
				component: Document,
			},
			{
				path: '/geo',
				name: 'geo',
				component: GeoCanvas,
			},
			{ path: '/geo/canvas', redirect: '/geo' },
			{ path: '/geo/console', name: 'geo-console', component: GeoConsole },
		],
	});
	// Open a listing from a list or map: the url keeps the search (/search, status) and the query (map viewport).
	router.beforeEach((to, from) => {
		if (!/\/detail_/.test(to.path) || /\/detail_/.test(from.path)) return true;
		const viewport = ['ne', 'sw', 'zoom'];
		const query = { ...to.query };
		if (!viewport.some((key) => query[key]) && viewport.every((key) => from.query[key])) {
			viewport.forEach((key) => (query[key] = from.query[key]));
		}
		const path = listingHrefFrom(to.path, from.path);
		const changed = path !== to.path || Object.keys(query).length !== Object.keys(to.query).length;
		return changed ? { path, query, hash: to.hash } : true;
	});
	return router;
}

export { createMemoryHistory };
