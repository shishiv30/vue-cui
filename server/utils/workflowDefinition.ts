/** The workflow definitions of `data/workflows/<id>.json`. */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../config.js';
import type { WorkflowDefinition } from '../../helpers/workflow.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../data/workflows');
const ID = /^[a-z0-9-]{1,40}$/;
/** Parsed files by id; development reads each time, so edits show. */
const read = new Map<string, WorkflowDefinition>();

export type LoadDefinition = (id: string) => WorkflowDefinition | undefined;

export const loadDefinitionFile: LoadDefinition = (id) => {
	let definition = read.get(id);
	if (definition) return definition;
	const file = path.join(DIR, `${id}.json`);
	if (!existsSync(file)) return undefined;
	definition = JSON.parse(readFileSync(file, 'utf8')) as WorkflowDefinition;
	if (config.mode !== 'development') read.set(id, definition);
	return definition;
};

/** The definition of a workflow id from a URL or body, if there is one. */
export function searchDefinitionById(id: unknown, load: LoadDefinition = loadDefinitionFile) {
	return typeof id === 'string' && ID.test(id) ? load(id) : undefined;
}
