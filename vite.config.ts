/// <reference types="vitest/config" />
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { build as esbuild } from 'esbuild';
import { injectManifest } from 'workbox-build';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';

const root = path.dirname(fileURLToPath(import.meta.url));
/** Dev only: no SW in dev (stale caches hide edits); serve a stub that clears any old registration. */
function devSwStub() {
	return {
		name: 'dev-sw-stub',
		apply: 'serve' as const,
		configureServer(server: {
			middlewares: {
				use: (
					fn: (
						req: { url?: string },
						res: { setHeader: (k: string, v: string) => void; end: (body: string) => void },
						next: () => void,
					) => void,
				) => void;
			};
		}) {
			server.middlewares.use((req, res, next) => {
				if (req.url?.split('?')[0] !== '/sw.js') {
					return next();
				}
				res.setHeader('Content-Type', 'text/javascript');
				res.end(
					"self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',()=>self.registration.unregister());",
				);
			});
		},
	};
}
/** Dev only: build copies client/assets/images to dist/images, so serve the same folder at /images. */
function devImages() {
	const dir = path.resolve(root, 'client/assets/images');
	return {
		name: 'dev-images',
		apply: 'serve' as const,
		configureServer(server: {
			middlewares: {
				use: (
					fn: (
						req: { url?: string },
						res: { setHeader: (k: string, v: string) => void; end: (body: Buffer) => void },
						next: () => void,
					) => void,
				) => void;
			};
		}) {
			server.middlewares.use((req, res, next) => {
				const url = req.url?.split('?')[0] ?? '';
				if (!url.startsWith('/images/')) {
					return next();
				}
				const file = path.join(dir, decodeURIComponent(url.slice('/images/'.length)));
				if (
					!file.startsWith(dir + path.sep) ||
					!fs.existsSync(file) ||
					!fs.statSync(file).isFile()
				) {
					return next();
				}
				const types: Record<string, string> = {
					'.jpg': 'image/jpeg',
					'.jpeg': 'image/jpeg',
					'.png': 'image/png',
					'.webp': 'image/webp',
					'.svg': 'image/svg+xml',
					'.gif': 'image/gif',
				};
				res.setHeader(
					'Content-Type',
					types[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
				);
				res.end(fs.readFileSync(file));
			});
		},
	};
}
/** Bundle sw.js (workbox imports) to dist/sw.js and inject the precache list of built assets. */
async function buildServiceWorker(dist: string) {
	const swDest = path.join(dist, 'sw.js');
	await esbuild({
		entryPoints: [path.resolve(root, 'sw.js')],
		bundle: true,
		minify: true,
		format: 'iife',
		outfile: swDest,
		define: { 'process.env.NODE_ENV': '"production"' },
	});
	const { count, warnings } = await injectManifest({
		swSrc: swDest,
		swDest,
		globDirectory: dist,
		globPatterns: ['*.min.js', '*.min.css', 'font.*', 'manifest.webmanifest'],
		// GeoConsole: admin only, not worth every visitor's bytes.
		globIgnores: ['sw.js', 'server/**', 'storybook/**', 'GeoConsole.min.js'],
	});
	warnings.forEach((w) => console.warn('[sw]', w));
	console.log(`[sw] precache ${count} files`);
}
function copyStatic() {
	return {
		name: 'copy-static',
		async closeBundle(this: { environment?: { name: string } }) {
			const dist = path.resolve(root, 'dist');
			fs.mkdirSync(dist, {
				recursive: true,
			});
			fs.copyFileSync(path.resolve(root, 'llms.txt'), path.join(dist, 'llms.txt'));
			const imagesFrom = path.resolve(root, 'client/assets/images');
			if (fs.existsSync(imagesFrom)) {
				fs.cpSync(imagesFrom, path.join(dist, 'images'), {
					recursive: true,
				});
			}
			fs.writeFileSync(
				path.join(dist, 'manifest.webmanifest'),
				JSON.stringify(
					{
						name: 'CUI pure framework',
						short_name: 'CUI pure framework',
						description: 'UI solution base on pure js and css.',
						display: 'standalone',
						theme_color: '#ffffff',
						background_color: '#ffffff',
						start_url: '/document',
						icons: [],
					},
					null,
					2,
				),
			);
			// The SSR build (`--ssr`) shares this hook; the SW belongs to the client build only.
			if (this.environment?.name === 'client') {
				await buildServiceWorker(dist);
			}
		},
	};
}
/** Browser Maps key from .env.local (app and local Storybook). Absent in the lib build. */
const googleMapsApiKey = loadEnv('development', root, 'GOOGLE_').GOOGLE_MAPS_API_KEY ?? '';
/** Same env and defaults as server/config.ts (`port`, `devServerHost`, `devServerPort`). */
const devEnv = loadEnv('development', root, ['PORT', 'DEV_SERVER_']);
const appPort = Number(devEnv.PORT) || 3000;
const appOrigin = `http://localhost:${appPort}`;
export default defineConfig({
	define: {
		__APP_BASE__: JSON.stringify(''),
		__GOOGLE_MAPS_API_KEY__: JSON.stringify(googleMapsApiKey),
	},
	plugins: [vue(), devSwStub(), devImages(), copyStatic()],
	build: {
		outDir: 'dist',
		emptyOutDir: true,
		cssCodeSplit: false,
		rollupOptions: {
			input: {
				property: path.resolve(root, 'client/src/main.ts'),
				/** CSS-only entry: emits dist/index.min.css, linked by client/src/index.html. */
				index: path.resolve(root, 'client/scss/index.scss'),
			},
			output: {
				entryFileNames: '[name].min.js',
				chunkFileNames: '[name].min.js',
				assetFileNames: (assetInfo) => {
					const name = assetInfo.names?.[0] || assetInfo.name || '';
					if (name.endsWith('.css')) {
						return 'index.min.css';
					}
					if (/\.(woff2?|ttf|eot)$/i.test(name)) {
						return 'font.[name][extname]';
					}
					if (/\.(svg|png|jpe?g|gif|ico|webp)$/i.test(name)) {
						return 'images/[name][extname]';
					}
					return 'assets/[name][extname]';
				},
			},
		},
	},
	environments: {
		/** `vite build --ssr`: keep `dist/server/entry-server.js`, the path server/index.ts imports. */
		ssr: {
			build: {
				rollupOptions: {
					output: {
						entryFileNames: '[name].js',
					},
				},
			},
		},
	},
	server: {
		port: Number(devEnv.DEV_SERVER_PORT) || 3001,
		host: devEnv.DEV_SERVER_HOST || 'localhost',
		proxy: Object.fromEntries(
			['/api', '/property', '/workflow/', '/document', '/about', '/llms.txt'].map((route) => [
				route,
				appOrigin,
			]),
		),
	},
	test: {
		projects: [
			{
				extends: true,
				plugins: [
					storybookTest({
						configDir: path.join(root, '.storybook'),
						...(process.env.SB_URL ? { storybookUrl: process.env.SB_URL } : {}),
					}),
				],
				test: {
					name: 'storybook',
					browser: {
						enabled: true,
						headless: true,
						provider: playwright({}),
						instances: [
							{
								browser: 'chromium',
							},
						],
					},
				},
			},
		],
	},
});
