/**
 * node:test reporter: writes the last geo canvas test round to test/results/geo-canvas.json,
 * read by the geo console "Tests" tab. `createdAt` = first round a test was seen (kept across runs).
 * Usage: npm run test:geo-report
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const RESULTS_FILE = path.resolve('test/results/geo-canvas.json');

export default async function* reporter(source) {
	const runAt = new Date().toISOString();
	const prev = existsSync(RESULTS_FILE) ? JSON.parse(readFileSync(RESULTS_FILE, 'utf8')) : {};
	const firstSeen = new Map((prev.tests || []).map((t) => [t.key, t.createdAt]));
	const tests = [];
	for await (const { type, data } of source) {
		if (type !== 'test:pass' && type !== 'test:fail') continue;
		if (data.details?.type === 'suite') continue;
		const file = data.file ? path.relative(process.cwd(), data.file) : '';
		const key = `${file}::${data.name}`;
		tests.push({
			key,
			file,
			name: data.name,
			passed: type === 'test:pass',
			ms: Math.round(data.details?.duration_ms || 0),
			error:
				type === 'test:fail'
					? String(data.details?.error?.cause?.message || data.details?.error?.message || '').slice(
							0,
							500,
						)
					: undefined,
			createdAt: firstSeen.get(key) || runAt,
		});
	}
	const failed = tests.filter((t) => !t.passed).length;
	mkdirSync(path.dirname(RESULTS_FILE), { recursive: true });
	writeFileSync(
		RESULTS_FILE,
		JSON.stringify({ runAt, total: tests.length, failed, tests }, null, '\t'),
	);
	yield `geo test report: ${tests.length - failed}/${tests.length} passed → ${path.relative(process.cwd(), RESULTS_FILE)}\n`;
}
