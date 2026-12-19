import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NODE_ENV = process.env.NODE_ENV || 'development';

if (NODE_ENV === 'production') {
	dotenv.config({ path: path.join(__dirname, '../.env.production'), override: false });
} else if (NODE_ENV === 'stage') {
	dotenv.config({ path: path.join(__dirname, '../.env.stage'), override: false });
} else {
	dotenv.config({ path: path.join(__dirname, '../.env'), override: false });
	dotenv.config({ path: path.join(__dirname, '../.env.local'), override: true });
}

const port = parseInt(process.env.PORT || '', 10) || 3000;
const devServerHost = process.env.DEV_SERVER_HOST || 'localhost';
const devServerPort = parseInt(process.env.DEV_SERVER_PORT || '', 10) || 3001;
const defaultOrigin = `http://${process.env.DOMAIN || 'localhost'}:${port}`;
const appHost = process.env.APP_HOST || defaultOrigin;
/** Env URL without a trailing slash. */
const envUrl = (name: string) => (process.env[name] || '').replace(/\/$/, '');

const config = {
	sessionSecret: process.env.SESSION_SECRET || '',
	port,
	domain: process.env.DOMAIN,
	mode: NODE_ENV,
	soaApiKey: process.env.SOA_API_KEY || '',
	propertyApiDomain: envUrl('PROPERTY_API_DOMAIN'),
	userApiDomain: envUrl('USER_API_DOMAIN'),
	marketStatisticsApiDomain: envUrl('MARKETSTATISTICS_API_DOMAIN'),
	geoBoundaryDomain: envUrl('GEO_BOUNDARY_DOMAIN'),
	/** Local boundary files `{dir}/{key}` (JSON string[] of encoded polylines), read before the upstream. */
	geoBoundaryDir:
		process.env.GEO_BOUNDARY_DIR || path.join(__dirname, '../data-out/boundaries/out'),
	/** Upstream call timeout in ms; a timed-out call returns null like any other SOA error. */
	soaTimeout: parseInt(process.env.SOA_TIMEOUT || '', 10) || 5000,
	appName: process.env.APP_NAME || 'Pure',
	appHost,
	/** CDN differs from appHost in prod; do not derive it from appHost. */
	cdnHost: process.env.CDN_HOST || process.env.APP_HOST || defaultOrigin,
	/** Vite dev server (`npm run dev`). */
	devServerUrl: `http://${devServerHost}:${devServerPort}`,
	devServerPort,
	devServerHost,
	dockerPort: process.env.CDN_HOST
		? parseInt(process.env.DOCKER_PORT || '', 10) || 3002
		: undefined,
	corsOrigins: [] as string[],
};

config.corsOrigins = [
	config.appHost,
	config.devServerUrl,
	...(config.dockerPort ? [`http://${config.domain || 'localhost'}:${config.dockerPort}`] : []),
];

console.log('[config] env APP_HOST:', process.env.APP_HOST ?? '(unset)');
console.log('[config] env CDN_HOST:', process.env.CDN_HOST ?? '(unset)');
console.log('[config] resolved appHost:', config.appHost);
console.log('[config] resolved cdnHost:', config.cdnHost);

export default config;
