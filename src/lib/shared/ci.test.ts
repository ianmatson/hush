import { describe, expect, it } from 'vitest';
import { ciFailing, ciFinished, ciPassing, ciRunning, ciWord, latestRunOfEachCheck } from './ci';

describe('CI states', () => {
	it('reads each GitHub state as passed, failed, or running', () => {
		expect(ciWord('SUCCESS')).toBe('success');
		expect(ciWord('FAILURE')).toBe('failure');
		expect(ciWord('ERROR')).toBe('failure');
		expect(ciWord('PENDING')).toBe('pending');
		expect(ciWord('EXPECTED')).toBe('pending');
		expect(ciWord(null)).toBeNull();
	});

	it('says whether CI passed, failed, runs, or finished', () => {
		expect(ciPassing('SUCCESS')).toBe(true);
		expect(ciFailing('ERROR')).toBe(true);
		expect(ciRunning('EXPECTED')).toBe(true);
		expect(ciFinished('FAILURE')).toBe(true);
		expect(ciFinished('PENDING')).toBe(false);
		expect(ciFinished(null)).toBe(false);
	});
});

describe('latestRunOfEachCheck', () => {
	const run = (
		check: string,
		workflow: string | null,
		startedAt: string | null,
		result: string
	) => ({
		check,
		workflow,
		startedAt,
		result
	});
	const results = (runs: ReturnType<typeof run>[]) =>
		latestRunOfEachCheck(runs, (r) => r).map((r) => `${r.check}: ${r.result}`);

	it('keeps only the newest run when a check ran more than once', () => {
		expect(
			results([
				run('auto-label', 'Auto Label PRs', '2026-12-16T21:51:02Z', 'cancelled'),
				run('build', 'Deploy', '2026-12-16T21:50:56Z', 'running'),
				run('auto-label', 'Auto Label PRs', '2026-12-16T21:51:48Z', 'success')
			])
		).toEqual(['auto-label: success', 'build: running']);
	});

	it('keeps the newest run when GitHub lists it first', () => {
		expect(
			results([
				run('semgrep', 'Semgrep', '2026-12-16T21:52:11Z', 'new'),
				run('semgrep', 'Semgrep', '2026-12-16T21:51:18Z', 'old')
			])
		).toEqual(['semgrep: new']);
	});

	it('keeps checks with the same name from different workflows', () => {
		expect(results([run('check', 'SEO', null, 'a'), run('check', 'Security', null, 'b')])).toEqual([
			'check: a',
			'check: b'
		]);
	});
});
