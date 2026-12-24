/**
 * The demo's "send". Nothing leaves the browser. It keeps the real pattern: once per run and step,
 * and after an unknown outcome only `again` sends (server side: `runOnce`).
 */
import { UnknownOutcome, type Submit } from '../../../../helpers/workflow';

export function createMockSubmit(delayMs = 800): Submit {
	const runs = new Map<string, 'sent' | 'unknown'>();
	return async ({ runId, step, answers, again }) => {
		const key = `${runId}\n${step}`;
		const known = runs.get(key);
		if (known === 'sent') return;
		if (known === 'unknown' && !again) throw new UnknownOutcome();
		await new Promise((resolve) => setTimeout(resolve, delayMs));
		const { timeout } = (answers[step] ?? {}) as { timeout?: boolean };
		if (timeout && !again) {
			runs.set(key, 'unknown');
			throw new UnknownOutcome();
		}
		runs.set(key, 'sent');
	};
}
