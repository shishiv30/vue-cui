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
const GeoCanvas = () => import('./pages/GeoCanvas.vue');
const GeoConsole = () => import('./pages/GeoConsole.vue');

export function createPropertyRouter(history: RouterHistory = createWebHistory()) {
	return createRouter({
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
}

export { createMemoryHistory };
