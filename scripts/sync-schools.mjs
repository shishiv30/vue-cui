// Syncs data/schools/<st>.csv from open data only (no SOA, no VPN):
//   1. nces-download  (npm run sync:nces)    NCES CCD + PSS + EDGE bulk files
//   2. nces-build     (npm run build:nces)   -> data/schools-nces/
//   3. merge:schools --refresh               NCES merged into our rows (ratings and older rows stay)
//   4. schools:idmap                         school ids for new schools, `id` column (helpers/schoolId.ts)
// Ratings and reviews are frozen in the CSVs: there is no rating source any more.
// Usage: npm run sync:schools -- [--state TX] [--skip-download]
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const args = process.argv.slice(2);
const stateArg = args.includes('--state') ? args[args.indexOf('--state') + 1].toUpperCase() : '';

function runStep(label, cmd, cmdArgs) {
	console.log(`== ${label}`);
	const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: root });
	if (res.status !== 0) throw new Error(`${label} failed (exit ${res.status})`);
}
const stateArgs = stateArg ? ['--state', stateArg] : [];
const tsx = (script, extra = []) => ['npx', ['tsx', `scripts/${script}`, ...extra]];

if (!args.includes('--skip-download'))
	runStep('nces download', 'node', ['scripts/nces-download.mjs']);
runStep('nces build', ...tsx('nces-build.mjs', stateArgs));
runStep('merge', ...tsx('schools-merge.mjs', ['--refresh', ...stateArgs]));
runStep('id map', ...tsx('schools-idmap.mjs', stateArgs));
