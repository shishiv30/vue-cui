import express from 'express';
import compression from 'compression';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import type { ViteDevServer } from 'vite';
import swaggerUi from 'swagger-ui-express';
import config from './config.js';

/** Client-only pages (no server page model) and their titles. */
const DOCUMENT_PAGES: Record<string, string> = {
	'/account': 'Account',
	'/document': 'Document',
	'/geo': 'Geo Canvas',
	'/geo/canvas': 'Geo Canvas',
	'/geo/console': 'Geo Console',
};
/** Never indexed. */
const PRIVATE_PATHS = ['/account', '/geo/console'];
import session from './middleware/session.js';
import linkToken, { withLinkQuery } from './middleware/linkToken.js';
import geo from './middleware/geo.js';
import { searchGeoByPoint } from './utils/searchGeoByPoint.js';
import router from './routes/index.js';
import { packVersion } from './routes/api.js';
import { withPageUser } from './page/header.js';
import { CACHE_CONTROL } from './utils/cacheControl.js';
import { withPublicState } from './utils/publicState.js';
import { split } from './utils/split.js';
import { searchEmptySettings } from './utils/optionalSettings.js';
import { attachAdminSocket } from './geoCanvas/adminSocket.js';
import { ENGINE as FEEDBACK_ENGINE } from './routes/api.geoCanvasFeedback.js';
import swaggerSpec from './swaggerConfig.js';
import { runWithSoaLogs } from './utils/requestLog.js';
import {
	loadHomePageState,
	loadPropertySearchPageState,
	loadPropertySitemapPageState,
	loadPropertyTrendsPageState,
	loadWorkflowPageState,
} from './utils/propertyPageState.js';
import { canonicalPropertyUrl } from '../helpers/routes/propertySpaRoutes.js';
type ListingPreloadState = {
	kind?: string;
	articles?: { img?: string }[];
	detail?: { album?: { images?: string[] } | null } | null;
};

function listingPreload(state: ListingPreloadState) {
	return state.detail?.album?.images?.[0] || state.articles?.[0]?.img || '';
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const isProd = config.mode === 'production' || config.mode === 'stage';

const app = express();
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use(compression());
app.use(linkToken);
session(app);
app.use(cors({ origin: config.corsOrigins }));
app.use((req, res, next) => {
	// `linkToken` may have set a stricter one.
	if (!res.getHeader('Referrer-Policy')) {
		res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
	}
	res.append('Link', '</llms.txt>; rel="describedby"');
	next();
});
app.use((_req, _res, next) => {
	runWithSoaLogs(() => next());
});

let vite: ViteDevServer | null = null;
let prodTemplate: string | undefined;

if (!isProd) {
	const { createServer } = await import('vite');
	vite = await createServer({
		root,
		server: { middlewareMode: true },
		appType: 'custom',
	});
	app.use((req, res, next) => {
		const pagePath = req.path;
		const handledByApp =
			pagePath === '/' ||
			pagePath === '/property' ||
			pagePath.startsWith('/property/') ||
			pagePath.startsWith('/workflow/') ||
			Object.hasOwn(DOCUMENT_PAGES, pagePath) ||
			pagePath === '/document.html' ||
			pagePath.startsWith('/api') ||
			pagePath === '/llms.txt';
		if (handledByApp) {
			next();
			return;
		}
		vite?.middlewares(req, res, next);
	});
} else {
	app.use(express.static(path.join(root, 'dist'), { redirect: false }));
}

app.get('/document.html', (_req, res) => {
	res.redirect(301, '/document');
});

app.use(async (req, res, next) => {
	const canonical = canonicalPropertyUrl(req.originalUrl || req.url);
	if (canonical !== (req.originalUrl || req.url)) {
		// 302 with a one-time value: no browser may remember that address.
		res.redirect(res.locals.linkQuery ? 302 : 301, withLinkQuery(res, canonical));
		return;
	}
	const pagePath = req.path.replace(/\/+$/, '') || '/';
	const isDocument = Object.hasOwn(DOCUMENT_PAGES, pagePath);
	let propertyPage:
		| Awaited<ReturnType<typeof loadPropertySearchPageState>>
		| Awaited<ReturnType<typeof loadPropertySitemapPageState>>
		| Awaited<ReturnType<typeof loadPropertyTrendsPageState>>
		| ReturnType<typeof loadWorkflowPageState>
		| null = null;
	try {
		propertyPage =
			pagePath === '/'
				? await loadHomePageState(req)
				: pagePath === '/property' || pagePath.startsWith('/property/sitemap')
					? await loadPropertySitemapPageState(req)
					: pagePath.startsWith('/property/trends/')
						? await loadPropertyTrendsPageState(req)
						: pagePath.startsWith('/property')
							? await loadPropertySearchPageState(req)
							: pagePath.startsWith('/workflow/')
								? loadWorkflowPageState(req, res)
								: null;
	} catch (error) {
		next(error);
		return;
	}
	if (!isDocument && !propertyPage) {
		next();
		return;
	}
	if (propertyPage && propertyPage.action === 'redirect') {
		res.redirect(res.locals.linkQuery ? 302 : 301, withLinkQuery(res, '/property/sitemap'));
		return;
	}
	try {
		const url = req.originalUrl || req.url;
		const templatePath = path.join(root, 'client/src/index.html');
		// Prod: read once, same template for every request. Dev: re-read so edits show.
		let template = isProd
			? (prodTemplate ??= fs.readFileSync(templatePath, 'utf8'))
			: fs.readFileSync(templatePath, 'utf8');
		let render: (pageUrl: string, pageState?: unknown) => Promise<{ html: string; state: unknown }>;
		if (!isProd && vite) {
			template = await vite.transformIndexHtml(url, template);
			template = template.replaceAll('/index.min.css', '/client/scss/index.scss');
			render = (await vite.ssrLoadModule('/client/src/entry-server.ts')).render as typeof render;
		} else {
			const serverEntry = pathToFileURL(path.join(root, 'dist/server/entry-server.js')).href;
			render = (await import(serverEntry)).render;
			template = template.replace('/client/src/main.ts', '/property.min.js');
		}
		const pageState =
			propertyPage && propertyPage.action === 'page'
				? (propertyPage.state as { title?: string; canonical?: string; robots?: string })
				: undefined;
		const title = pageState?.title || DOCUMENT_PAGES[pagePath] || 'Property';
		template = template.replace('<title>Property</title>', `<title>${title}</title>`);
		// Signed out too: the same address shows the user's data after sign-in.
		if (pagePath === '/account') res.set('Cache-Control', CACHE_CONTROL.PRIVATE_PAGE);
		const state = await withPublicState(req, res, withPageUser(req, res, pageState));
		const rendered = await render(url, state);
		// SSR-only head tags (canonical, preload); the client does not update them.
		const attr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
		const canonical = (pageState as { canonical?: string } | undefined)?.canonical || req.path;
		const head = [`<link rel="canonical" href="${attr(config.appHost + canonical)}" />`];
		const robots =
			(pageState as { robots?: string } | undefined)?.robots ||
			(pagePath.startsWith('/admin') || PRIVATE_PATHS.includes(pagePath)
				? 'noindex, nofollow'
				: '');
		if (robots) {
			head.push(`<meta name="robots" content="${attr(robots)}" />`);
		}
		// A page of a state (/property/tx/…): prefetch that state's school and anchor packs, so the
		// geo canvas finds them in the HTTP cache (same URL the client cache fetches).
		const stateCode = pagePath.match(/^\/property\/([a-z]{2})(?:\/|$)/i)?.[1].toUpperCase();
		for (const label of stateCode ? ['school', 'poi'] : []) {
			const version = packVersion(label, stateCode!);
			if (version) {
				const href = `${config.appHost}/api/${label}/pack/${stateCode}?v=${version}`;
				head.push(`<link rel="prefetch" href="${attr(href)}" as="fetch" crossorigin />`);
			}
		}
		const preloadImage = listingPreload(rendered.state as ListingPreloadState);
		if (preloadImage) {
			head.push(`<link rel="preload" href="${attr(preloadImage)}" as="image" />`);
		}
		const page = template
			.replace('<!--app-head-->', head.join('\n\t'))
			.replace('<!--app-html-->', rendered.html)
			.replace('<!--app-state-->', JSON.stringify(rendered.state).replace(/</g, '\\u003c'));
		res.status(200).set({ 'Content-Type': 'text/html' }).end(page);
	} catch (error) {
		const err = error instanceof Error ? error : new Error(String(error));
		vite?.ssrFixStacktrace(err);
		next(err);
	}
});

app.use('/', router);

await geo(app);
const server = app.listen(config.port, () => {
	console.log(`App listening on ${config.appHost}`);
	console.log(`API docs at ${config.appHost}/api-docs`);
	console.log(`Property page at ${config.appHost}/property`);
	console.log(`Home page at ${config.appHost}/`);
	console.log(`Document page at ${config.appHost}/document`);
	// In the background, so the first location lookup does not wait.
	void searchGeoByPoint.warm();
	split.warm();
	const off = searchEmptySettings();
	if (off.length) console.log(`[config] off, empty value: ${off.join(', ')}`);
});
attachAdminSocket(server, { engine: FEEDBACK_ENGINE });
