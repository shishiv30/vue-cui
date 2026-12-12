import { emitPhase } from '../components/emitPhase';

export type AdminSocketState = 'connecting' | 'live' | 'down';
export type AdminMessage = { type: string; data: any };

const PATH = '/ws/admin/geo-canvas';
export const BACKOFF_START = 1000;
export const BACKOFF_MAX = 30000;

/** Next reconnect delay: doubles, capped. */
export const nextDelay = (ms: number) => Math.min(ms * 2, BACKOFF_MAX);

/** Admin WebSocket with reconnect backoff. Returns `close()`. Browser only. */
export function connectAdminSocket(
	onMessage: (msg: AdminMessage) => void,
	onState: (state: AdminSocketState) => void,
) {
	let ws: WebSocket | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let delay = BACKOFF_START;
	let closed = false;
	const setState = (s: AdminSocketState) => {
		onState(s);
		emitPhase(`state-${s}`, 'adminSocket', null);
	};
	const open = () => {
		setState('connecting');
		const proto = location.protocol === 'https:' ? 'wss' : 'ws';
		ws = new WebSocket(`${proto}://${location.host}${PATH}`);
		ws.onopen = () => {
			delay = BACKOFF_START;
			setState('live');
		};
		ws.onmessage = (e) => {
			try {
				onMessage(JSON.parse(e.data));
			} catch {
				// ignore a bad frame
			}
		};
		ws.onclose = () => {
			if (closed) return;
			setState('down');
			timer = setTimeout(open, delay);
			delay = nextDelay(delay);
		};
	};
	open();
	return () => {
		closed = true;
		clearTimeout(timer);
		ws?.close();
	};
}
