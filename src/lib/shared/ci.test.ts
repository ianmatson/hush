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
	const run = (check: string, source: string, attempt: number, result: string) => ({
		check,
		source,
		attempt,
		result
	});
	const results = (runs: ReturnType<typeof run>[]) =>
		latestRunOfEachCheck(runs, (r) => r).map((r) => `${r.check}: ${r.result}`);

	it('keeps only the newest run when a check ran more than once', () => {
		expect(
			results([
				run('auto-label', 'workflow 1', 100, 'cancelled'),
				run('build', 'workflow 2', 90, 'running'),
				run('auto-label', 'workflow 1', 120, 'success')
			])
		).toEqual(['auto-label: success', 'build: running']);
	});

	it('keeps the newest run when GitHub lists it first', () => {
		expect(
			results([run('semgrep', 'workflow 3', 200, 'new'), run('semgrep', 'workflow 3', 150, 'old')])
		).toEqual(['semgrep: new']);
	});

	it('keeps jobs with the same name from one workflow run', () => {
		expect(
			results([
				run('test', 'workflow 6', 10, 'old'),
				run('test', 'workflow 6', 20, 'failure'),
				run('test', 'workflow 6', 20, 'success')
			])
		).toEqual(['test: failure', 'test: success']);
	});

	it('keeps checks with the same name from different sources', () => {
		expect(
			results([run('check', 'workflow 4', 1, 'a'), run('check', 'workflow 5', 2, 'b')])
		).toEqual(['check: a', 'check: b']);
	});
});
