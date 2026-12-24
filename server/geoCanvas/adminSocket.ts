// @ts-nocheck
import { WebSocketServer } from 'ws';
import { logStep } from '../utils/requestLog.js';
import { isAdmin } from './adminAuth.js';
import { feedbackBuffer } from './feedbackBuffer.js';
import { searchRecordsByDay, summarize } from './feedbackStore.js';

export const WS_PATH = '/ws/admin/geo-canvas';
export const STATS_MS = 10_000;
const HELLO_MAX = 200;

const today = () => new Date().toISOString().slice(0, 10);
let wss = null;
let engine = '';

/** Send one JSON message to every connected admin client. */
export function broadcast(type: string, data: unknown) {
	if (!wss) return;
	const text = JSON.stringify({ type, data });
	for (const c of wss.clients) if (c.readyState === 1) c.send(text);
}

async function stats() {
	return { ...summarize(await searchRecordsByDay(today())), engine };
}

/** Attach the admin WebSocket to an http server. Upgrades need the admin cookie, else 401. */
export function attachAdminSocket(server, opts = {}) {
	engine = opts.engine || '';
	const buffer = opts.buffer || feedbackBuffer;
	wss = new WebSocketServer({ noServer: true });
	server.on('upgrade', (req, socket, head) => {
		const pathname = String(req.url || '').split('?')[0];
		if (pathname !== WS_PATH) return;
		if (!isAdmin(req.headers.cookie)) {
			logStep('geoCanvasAdmin.wsRejected');
			socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
			socket.destroy();
			return;
		}
		wss.handleUpgrade(req, socket, head, async (ws) => {
			logStep('geoCanvasAdmin.wsOpen', { clients: wss.clients.size });
			const records = await searchRecordsByDay(today());
			ws.send(
				JSON.stringify({
					type: 'hello',
					data: { stats: await stats(), records: records.slice(0, HELLO_MAX) },
				}),
			);
		});
	});
	buffer.on('record', (r) => broadcast('record', r));
	buffer.on('flushed', (f) => broadcast('flushed', f));
	const timer = setInterval(async () => {
		if (wss.clients.size) broadcast('stats', await stats());
	}, STATS_MS);
	timer.unref();
	return wss;
}
