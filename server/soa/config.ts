/**
 * SOA settings: names, defaults and value files of this folder (docs/integration/soa/config.md).
 * Only erasable TypeScript here, so plain `node` can import it from `.js` scripts.
 */
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const NODE_ENV = process.env.NODE_ENV || 'development';

if (NODE_ENV === 'production') {
	dotenv.config({ path: path.join(dir, '.env.production'), override: false });
} else if (NODE_ENV === 'stage') {
	dotenv.config({ path: path.join(dir, '.env.stage'), override: false });
} else {
	dotenv.config({ path: path.join(dir, '.env'), override: false });
	dotenv.config({ path: path.join(dir, '.env.local'), override: true });
}

/** Env URL without a trailing slash. */
const envUrl = (name: string) => (process.env[name] || '').replace(/\/$/, '');

/** Plain mutable object: tests stub it. */
const config = {
	soaApiKey: process.env.SOA_API_KEY || '',
	propertyApiDomain: envUrl('PROPERTY_API_DOMAIN'),
	userApiDomain: envUrl('USER_API_DOMAIN'),
	marketStatisticsApiDomain: envUrl('MARKETSTATISTICS_API_DOMAIN'),
	geoBoundaryDomain: envUrl('GEO_BOUNDARY_DOMAIN'),
	avmApiDomain: envUrl('AVM_API_DOMAIN'),
	ratesApiDomain: envUrl('RATES_API_DOMAIN'),
	/** Homeowner gRPC `host:port`, not a URL. */
	homeownerGrpcHost: process.env.HOMEOWNER_GRPC_HOST || '',
	homeownerProtoPath: process.env.HOMEOWNER_PROTO_PATH || '',
	/** Optional `Soa-Api-Consumer-Source` request header. Empty: not sent. */
	soaConsumerSource: process.env.SOA_CONSUMER_SOURCE || '',
	/** Upstream call timeout in ms; a timed-out call returns null like any other SOA error. */
	soaTimeout: parseInt(process.env.SOA_TIMEOUT || '', 10) || 5000,
};

const missing = [
	'SOA_API_KEY',
	'PROPERTY_API_DOMAIN',
	'USER_API_DOMAIN',
	'MARKETSTATISTICS_API_DOMAIN',
	'GEO_BOUNDARY_DOMAIN',
].filter((name) => !process.env[name]);
if (missing.length) console.warn(`[soa-config] not set: ${missing.join(', ')}`);

/** Optional features: empty turns one off quietly. */
const off = [
	'AVM_API_DOMAIN',
	'RATES_API_DOMAIN',
	'HOMEOWNER_GRPC_HOST',
	'HOMEOWNER_PROTO_PATH',
].filter((name) => !process.env[name]);
if (off.length) console.warn(`[soa-config] off, empty value: ${off.join(', ')}`);

/** What `scripts/soa-reverse-proxy.js` forwards: path prefix, env name, upstream URL. */
export const proxyRoutes = (
	[
		['/property', 'PROPERTY_API_DOMAIN'],
		['/user', 'USER_API_DOMAIN'],
		['/market', 'MARKETSTATISTICS_API_DOMAIN'],
		['/boundary', 'GEO_BOUNDARY_DOMAIN'],
		['/avm', 'AVM_API_DOMAIN'],
		['/rates', 'RATES_API_DOMAIN'],
	] as const
).map(([prefix, name]) => ({ prefix, name, target: envUrl(name) }));

export default config;
