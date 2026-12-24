/** `/api/workflow/*` (docs/integration/workflow/storage.md): save and restore a workflow. */
import express, { type Request, type Response } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { guard } from '../middleware/guard.js';
import { sendResult } from '../utils/sendResult.js';
import { logStep } from '../utils/requestLog.js';
import { CACHE_CONTROL } from '../utils/cacheControl.js';
import { workflowStore } from '../utils/workflowStore.js';
import { fail, ok } from '../../helpers/types/result.js';
import type { WorkflowDefinition, WorkflowState } from '../../helpers/workflow.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/workflows');
const ID = /^[a-z0-9-]{1,40}$/;
const RUN_ID = /^[\w-]{1,64}$/;
const STATE_FIELDS = [
	'id',
	'version',
	'runId',
	'step',
	'path',
	'answers',
	'lock',
	'revision',
	'done',
];

export type LoadDefinition = (id: string) => WorkflowDefinition | undefined;

const loadFile: LoadDefinition = (id) => {
	const file = path.join(DIR, `${id}.json`);
	return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
};

/** The definition of a workflow id from a URL or body, if there is one. */
export function searchDefinitionById(id: unknown, load: LoadDefinition = loadFile) {
	return typeof id === 'string' && ID.test(id) ? load(id) : undefined;
}

type SessionRequest = Request & { session?: object; sessionID: string };

function isObject(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0;

/** Known fields and known step ids only. */
function isState(definition: WorkflowDefinition, state: unknown): state is WorkflowState {
	if (!isObject(state)) return false;
	const keys = Object.keys(state);
	if (keys.length !== STATE_FIELDS.length || !keys.every((key) => STATE_FIELDS.includes(key))) {
		return false;
	}
	const { id, version, runId, step, path: steps, answers, lock, revision, done } = state;
	const known = (name: unknown) =>
		typeof name === 'string' && Object.hasOwn(definition.steps, name);
	return (
		id === definition.id &&
		isCount(version) &&
		typeof runId === 'string' &&
		RUN_ID.test(runId) &&
		Array.isArray(steps) &&
		steps[0] === definition.start &&
		steps.every(known) &&
		new Set(steps).size === steps.length &&
		steps.includes(step) &&
		isObject(answers) &&
		Object.keys(answers).every(known) &&
		isCount(lock) &&
		(lock as number) <= steps.length &&
		isCount(revision) &&
		typeof done === 'boolean'
	);
}

export function createWorkflowRouter({ load = loadFile, store = workflowStore } = {}) {
	// WF-10: pick the SOA store here for a signed-in user. Until then this is the only one.
	const router = express.Router();
	router.use((_req, res, next) => {
		res.set('Cache-Control', CACHE_CONTROL.NO_STORE);
		next();
	});
	const post = guard({ maxBody: '20kb' });
	const find = (id: unknown) => searchDefinitionById(id, load);

	/**
	 * @openapi
	 * /workflow/get:
	 *   get:
	 *     summary: The saved state of a workflow for this browser session
	 *     parameters:
	 *       - { in: query, name: id, required: true, schema: { type: string } }
	 *     responses:
	 *       200: { description: "`{ state }`; `state` is null when nothing is saved" }
	 *       404: { description: "not_found: unknown workflow" }
	 *     tags: [Workflow]
	 */
	router.get('/get', (req: Request, res: Response) => {
		const definition = find(req.query.id);
		if (!definition) return sendResult(res, fail('not_found'));
		const { session, sessionID } = req as SessionRequest;
		const state = session ? store.get(sessionID, definition.id) : null;
		logStep('workflow.get', { id: definition.id, found: !!state });
		sendResult(res, ok({ state }));
	});

	/**
	 * @openapi
	 * /workflow/save:
	 *   post:
	 *     summary: Save a workflow state
	 *     requestBody:
	 *       required: true
	 *       content:
	 *         application/json:
	 *           schema:
	 *             type: object
	 *             required: [id, state]
	 *             properties:
	 *               id: { type: string }
	 *               state:
	 *                 type: object
	 *                 description: WorkflowState. `revision` is the last one the server gave (0 first).
	 *     responses:
	 *       200: { description: "`{ revision }`, the new one" }
	 *       400: { description: "invalid_input: wrong shape, unknown step or too large" }
	 *       403: { description: "not_allowed: bad origin or no session" }
	 *       404: { description: "not_found: unknown workflow" }
	 *       409: { description: "conflict: a newer save exists, load again" }
	 *     tags: [Workflow]
	 */
	router.post('/save', post, (req: Request, res: Response) => {
		const { session, sessionID } = req as SessionRequest;
		if (!session) return sendResult(res, fail('not_allowed'));
		const { id, state, ...rest } = req.body;
		const definition = find(id);
		if (!definition) return sendResult(res, fail('not_found'));
		if (Object.keys(rest).length || !isState(definition, state)) {
			return sendResult(res, fail('invalid_input'));
		}
		// Ids and counts only: never the answers.
		logStep('workflow.save', { id, step: state.step, revision: state.revision });
		sendResult(res, store.save(sessionID, state));
	});

	/**
	 * @openapi
	 * /workflow/clear:
	 *   post:
	 *     summary: Delete the saved state (start over)
	 *     requestBody:
	 *       required: true
	 *       content:
	 *         application/json:
	 *           schema: { type: object, required: [id], properties: { id: { type: string } } }
	 *     responses:
	 *       200: { description: "`{ ok: true }`" }
	 *       404: { description: "not_found: unknown workflow" }
	 *     tags: [Workflow]
	 */
	router.post('/clear', post, (req: Request, res: Response) => {
		const { session, sessionID } = req as SessionRequest;
		const definition = find(req.body.id);
		if (!definition) return sendResult(res, fail('not_found'));
		if (session) store.clear(sessionID, definition.id);
		logStep('workflow.clear', { id: definition.id });
		sendResult(res, ok(undefined));
	});

	return router;
}

export default createWorkflowRouter();
