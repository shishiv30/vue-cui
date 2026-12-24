import { createWebHistory } from 'vue-router';
import { createApp } from './app';
import { installLinkInterceptor } from './linkInterceptor';
import { initFromStorage, syncToStorage } from './utils/clientData';
import { installTracking } from './utils/track';
import { installGa } from './utils/ga';

installTracking();
const { app, router, store } = createApp(createWebHistory());
const stateEl = document.getElementById('__INITIAL_STATE__');
if (stateEl?.textContent) {
	store.hydrate(JSON.parse(stateEl.textContent));
}
installGa(store.gaId, router);
router.isReady().then(async () => {
	await initFromStorage(store);
	installLinkInterceptor(router);
	app.mount('#app');
	syncToStorage(store);
});

// Offline caching (dist/sw.js, built from /sw.js). Dev serves a stub that unregisters it.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
	window.addEventListener('load', () => {
		navigator.serviceWorker.register('/sw.js').catch(() => {});
	});
}
