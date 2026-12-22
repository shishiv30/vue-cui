import { readFileSync } from 'fs';
import path from 'path';
import { enrichDir, type EnrichKind } from '../../helpers/enrichSchema.js';

/** Sidecar CSV text of one state (scripts/enrich.mjs), '' when there is none yet. */
export function readEnrichText(kind: EnrichKind, state: string): string {
	try {
		return readFileSync(
			path.join(process.cwd(), enrichDir(kind), `${state.toLowerCase()}.csv`),
			'utf8',
		);
	} catch {
		return '';
	}
}
