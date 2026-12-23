import { QueryObserver } from '@tanstack/svelte-query';
import { beforeEach, expect, it, vi } from 'vitest';
import type { ViewedFiles } from './shared/diff';

vi.mock('$app/environment', () => ({ browser: false }));
const api = vi.hoisted(() => ({ setFileViewed: vi.fn(), viewedFiles: vi.fn() }));
vi.mock('$lib/api', () => ({ api, ApiError: class extends Error {} }));

const { keys, pullViewedQuery, queryClient, readAgain } = await import('./queries');
const { setFileViewed, shownViewedFiles } = await import('./viewed-files');

const WEB = { repo: 'acme/web', number: 7 };

const viewed = (...paths: string[]): ViewedFiles =>
	Object.fromEntries(paths.map((path) => [path, 'VIEWED']));

const markViewed = (path: string) => setFileViewed(WEB, 'PR_7', path, true);
const pendingMarks = () => shownViewedFiles(WEB, {});

function openFiles() {
	const read = new QueryObserver(queryClient, pullViewedQuery(WEB.repo, WEB.number));
	read.subscribe(() => {});
	return {
		read: () => read.getCurrentResult().data?.viewed,
		shown: () => shownViewedFiles(WEB, read.getCurrentResult().data?.viewed)
	};
}

function readsToAnswer(count: number) {
	const reads = Array.from({ length: count }, () =>
		Promise.withResolvers<{ viewed: ViewedFiles }>()
	);
	for (const { promise } of reads) api.viewedFiles.mockReturnValueOnce(promise);
	return reads.map(
		({ resolve }) =>
			(...paths: string[]) =>
				resolve({ viewed: viewed(...paths) })
	);
}

const started = (reads: number) =>
	vi.waitFor(() => expect(api.viewedFiles).toHaveBeenCalledTimes(reads));

const everythingElseSettled = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
	queryClient.clear();
	api.viewedFiles.mockReset();
	api.setFileViewed.mockReset().mockResolvedValue(undefined);
});

it('keeps the mark over an answer that is older than it, until GitHub refuses it', async () => {
	const github = Promise.withResolvers<void>();
	api.setFileViewed.mockReturnValue(github.promise);
	const written = markViewed('a.ts');
	expect(shownViewedFiles(WEB, viewed('b.ts'))).toEqual(viewed('a.ts', 'b.ts'));
	expect(shownViewedFiles({ ...WEB, number: 8 })).toEqual({});
	github.reject(new Error('Refused'));
	await expect(written).rejects.toThrow('Refused');
	expect(shownViewedFiles(WEB, viewed('b.ts'))).toEqual(viewed('b.ts'));
});

it('does not take the answer of a read that started before the mark', async () => {
	const [answerFirst, answerSecond] = readsToAnswer(2);
	const files = openFiles();
	await markViewed('a.ts');
	await started(2);
	answerFirst();
	await everythingElseSettled();
	expect(files.shown()).toEqual(viewed('a.ts'));
	answerSecond('a.ts');
	await vi.waitFor(() => expect(pendingMarks()).toEqual({}));
	expect(files.read()).toEqual(viewed('a.ts'));
});

it.each([
	['while the first read runs', false],
	['after the first read', true]
])('keeps each of three quick marks %s', async (_, isRead) => {
	const [answerFirst, answerSecond, answerThird, answerFourth] = readsToAnswer(4);
	const files = openFiles();
	if (isRead) {
		answerFirst();
		await vi.waitFor(() => expect(files.read()).toEqual({}));
	}
	for (const [at, path] of ['a.ts', 'b.ts', 'c.ts'].entries()) {
		await markViewed(path);
		await started(at + 2);
	}
	answerSecond('a.ts');
	answerThird('a.ts', 'b.ts');
	await everythingElseSettled();
	expect(files.shown()).toEqual(viewed('a.ts', 'b.ts', 'c.ts'));
	answerFourth('a.ts', 'b.ts', 'c.ts');
	await vi.waitFor(() => expect(pendingMarks()).toEqual({}));
	expect(files.read()).toEqual(viewed('a.ts', 'b.ts', 'c.ts'));
});

it('keeps the mark when something else reads the files again', async () => {
	const [answerFirst, , answerThird] = readsToAnswer(3);
	const files = openFiles();
	answerFirst();
	await vi.waitFor(() => expect(files.read()).toEqual({}));
	await markViewed('a.ts');
	await started(2);
	void readAgain(keys.pullViewed(WEB.repo, WEB.number));
	await started(3);
	await everythingElseSettled();
	expect(files.shown()).toEqual(viewed('a.ts'));
	answerThird('a.ts');
	await vi.waitFor(() => expect(pendingMarks()).toEqual({}));
	expect(files.read()).toEqual(viewed('a.ts'));
});
