// @ts-nocheck
import { ok, type ErrorCode, type Result } from '../../helpers/types/result.js';
import config from './config.js';
import { upstreamFailure } from './errors.js';
import { addSoaCurl } from '../utils/requestLog.js';

/**
 * Parse an SOA response body. Some upstreams send raw control characters inside JSON strings;
 * those are replaced by spaces only when the first parse fails. Returns null for an empty body
 * and the raw text when it is not JSON.
 */
export function parseSoaText(text) {
	if (!text || text.trim() === '') return null;
	try {
		return JSON.parse(text);
	} catch {
		try {
			// eslint-disable-next-line no-control-regex
			return JSON.parse(text.replace(/[\u0000-\u001F]/g, ' '));
		} catch {
			return text;
		}
	}
}
const MASK = '***';
const PRIVATE_FIELD =
	/passw(or)?d|secret|token|api_?key|^otp$|e-?mail|phone|(first|last|full)_?name/i;
const EMAIL = /[^\s/?&=@]+(?:@|%40)[^\s/?&=@]+/gi;

/** `isPrivate`: also hides every query value and every path part with a digit (ids), except `v2`. */
function maskUrl(urlStr, isPrivate) {
	const [address, query] = urlStr.split('?');
	const [, origin, path] = address.match(/^(\w+:\/\/[^/]*)?(.*)$/);
	const safePath = isPrivate ? path.replace(/\/(?!v\d+(?:\/|$))[^/]*\d[^/]*/g, `/${MASK}`) : path;
	const safeQuery = query?.replace(/([^=&]+)=([^&]*)/g, (pair, name) =>
		isPrivate || PRIVATE_FIELD.test(name) ? `${name}=${MASK}` : pair,
	);
	const safe = safeQuery ? `${safePath}?${safeQuery}` : safePath;
	return (origin || '') + safe.replace(EMAIL, MASK);
}

function maskBody(body, isPrivate) {
	if (isPrivate) return MASK;
	return JSON.stringify(JSON.parse(body), (name, value) => {
		if (PRIVATE_FIELD.test(name)) return MASK;
		return typeof value === 'string' ? value.replace(EMAIL, MASK) : value;
	});
}

/** The curl reaches the browser (`logs` in page data), so secrets and personal data are masked. */
function curlForSoa(urlStr, init, isPrivate) {
	let curl = `curl -X ${init.method}`;
	Object.entries(init.headers).forEach(([name, value]) => {
		const shown = /key|token|authorization|cookie/i.test(name) ? MASK : value;
		curl += ` -H "${name}: ${shown}"`;
	});
	if (init.body) {
		const safeBody = maskBody(init.body, isPrivate).replace(/"/g, '\\"');
		curl += ` -d "${safeBody}"`;
	}
	curl += ` "${maskUrl(urlStr, isPrivate)}"`;
	return curl;
}

function recordSoaCurl(curl) {
	addSoaCurl(curl);
	if (process.env.NODE_ENV === 'development') {
		console.info(curl);
	}
}
/**
 * Call any SOA API by base URL, method and path. Uses X-MData-Key from config (SOA_API_KEY).
 * @param {string} baseUrl - Base URL without trailing slash (e.g. config.propertyApiDomain)
 * @param {string} method - GET, POST, PUT, DELETE, etc.
 * @param {string} path - Path including leading slash (e.g. /listings/new)
 * @param {Object} [options] - Optional. query: object for query string; body: object for POST/PUT body.
 *   isPrivate: true for user and lead calls; the logged curl then hides the whole body, query values and ids.
 *   onFail: called with the HTTP status when the call fails (undefined: network or timeout), for
 *   callers that tell an outage from "not found" (`errors.ts`).
 * @returns {Promise<unknown>}
 */
export async function fetchFromSoa(baseUrl, method, path, options = {}) {
	let status;
	try {
		if (!baseUrl) {
			throw new Error('SOA base URL is required');
		}
		const base = baseUrl.replace(/\/$/, '');
		const pathStr = path.startsWith('/') ? path : `/${path}`;
		let urlStr = `${base}${pathStr}`;
		if (options.query && typeof options.query === 'object') {
			const params = new URLSearchParams();
			Object.entries(options.query).forEach(([k, v]) => {
				if (v !== undefined && v !== '') params.set(k, `${v}`);
			});
			const q = params.toString();
			if (q) urlStr += `?${q}`;
		}
		const headers = { 'Content-Type': 'application/json' };
		if (config.soaApiKey) {
			headers['X-MData-Key'] = config.soaApiKey;
		}
		if (config.soaConsumerSource) {
			headers['Soa-Api-Consumer-Source'] = config.soaConsumerSource;
		}
		const init = {
			method: method.toUpperCase(),
			headers,
		};
		if (options.body != null && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
			init.body = JSON.stringify(options.body);
		}
		recordSoaCurl(curlForSoa(urlStr, init, options.isPrivate));
		const response = await fetch(urlStr, {
			...init,
			signal: AbortSignal.timeout(config.soaTimeout),
		});
		if (!response.ok) {
			status = response.status;
			throw new Error(
				`SOA API ${method} ${maskUrl(path, options.isPrivate)}: ${response.status} ${response.statusText}`,
			);
		}
		return parseSoaText(await response.text());
	} catch (error) {
		console.error('Error calling SOA API:', error);
		options.onFail?.(status);
		return null;
	}
}

/**
 * `fetchFromSoa` as a `Result`: a failed call is told apart from an empty answer. `statuses`: what
 * an upstream status means for this call (`errors.ts`).
 */
export async function requestSoa(
	baseUrl: string,
	method: string,
	path: string,
	{
		statuses,
		...options
	}: {
		query?: object;
		body?: object;
		isPrivate?: boolean;
		statuses?: Record<number, ErrorCode>;
	} = {},
): Promise<Result<any>> {
	let failure: Result<never> | undefined;
	const data = await fetchFromSoa(baseUrl, method, path, {
		...options,
		onFail: (status?: number) => (failure = upstreamFailure(status, statuses)),
	});
	return failure ?? ok(data);
}
