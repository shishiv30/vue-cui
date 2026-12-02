// @ts-nocheck
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import config from '../config.js';

const soaRequestStore = new AsyncLocalStorage();

export function runWithSoaLogs(next) {
	soaRequestStore.run({ curls: [], requestId: randomUUID(), steps: [] }, next);
}

export function logStep(name, detail) {
	const store = soaRequestStore.getStore();
	const requestId = store?.requestId || '-';
	if (store) {
		store.steps.push({ name, at: new Date().toISOString() });
	}
	const quiet = config.mode === 'production' || config.mode === 'stage';
	const line = quiet ? { requestId, step: name } : { requestId, step: name, detail };
	console.log(JSON.stringify(line));
}

export function getSoaLogs() {
	const store = soaRequestStore.getStore();
	return { curls: store ? store.curls.slice() : [] };
}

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
function curlForSoa(urlStr, init) {
	let curl = `curl -X ${init.method}`;
	Object.entries(init.headers).forEach(([name, value]) => {
		const shown = /key|token|authorization/i.test(name) ? '***' : value;
		curl += ` -H "${name}: ${shown}"`;
	});
	if (init.body) {
		const safeBody = init.body.replace(/"/g, '\\"');
		curl += ` -d "${safeBody}"`;
	}
	curl += ` "${urlStr}"`;
	return curl;
}

function recordSoaCurl(curl) {
	const store = soaRequestStore.getStore();
	if (store) {
		store.curls.push(curl);
	}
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
 * @returns {Promise<unknown>}
 */
export async function fetchFromSoa(baseUrl, method, path, options = {}) {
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
		if (config.soaAPIKey) {
			headers['X-MData-Key'] = config.soaAPIKey;
		}
		const init = {
			method: method.toUpperCase(),
			headers,
		};
		if (options.body != null && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
			init.body = JSON.stringify(options.body);
		}
		recordSoaCurl(curlForSoa(urlStr, init));
		const response = await fetch(urlStr, {
			...init,
			signal: AbortSignal.timeout(config.soaTimeout),
		});
		if (!response.ok) {
			throw new Error(`SOA API ${method} ${path}: ${response.status} ${response.statusText}`);
		}
		return parseSoaText(await response.text());
	} catch (error) {
		console.error('Error calling SOA API:', error);
		return null;
	}
}

export default {
	fetchFromSoa,
};
