import { QueryObserver } from '@tanstack/svelte-query';
import { expect, it, vi } from 'vitest';
import type { ViewedFiles } from './shared/diff';

vi.mock('$app/environment', () => ({ browser: false }));
const api = vi.hoisted(() => ({ setFileViewed: vi.fn(), viewedFiles: vi.fn() }));
vi.mock('$lib/api', () => ({ api, ApiError: class extends Error {} }));

const { pullViewedQuery, queryClient } = await import('./queries');
const { setFileViewed, shownViewedFiles } = await import('./viewed-files');

const WEB = { repo: 'acme/web', number: 7 };

it('keeps the mark over an answer that is older than it, until GitHub refuses it', async () => {
	const github = Promise.withResolvers<void>();
	api.setFileViewed.mockReturnValue(github.promise);
	const written = setFileViewed(WEB, 'PR_7', 'a.ts', true);
	expect(shownViewedFiles(WEB, { 'b.ts': 'VIEWED' })).toEqual({
		'a.ts': 'VIEWED',
		'b.ts': 'VIEWED'
	});
	expect(shownViewedFiles({ ...WEB, number: 8 })).toEqual({});
	github.reject(new Error('Refused'));
	await expect(written).rejects.toThrow('Refused');
	expect(shownViewedFiles(WEB, { 'b.ts': 'VIEWED' })).toEqual({ 'b.ts': 'VIEWED' });
});

it('keeps the mark when the first read started before it and ends after it', async () => {
	const olderThanTheMark = Promise.withResolvers<{ viewed: ViewedFiles }>();
	api.viewedFiles
		.mockReturnValueOnce(olderThanTheMark.promise)
		.mockResolvedValueOnce({ viewed: { 'a.ts': 'VIEWED' } });
	api.setFileViewed.mockResolvedValue(undefined);
	const read = new QueryObserver(queryClient, pullViewedQuery(WEB.repo, WEB.number));
	const stop = read.subscribe(() => {});
	const written = setFileViewed(WEB, 'PR_7', 'a.ts', true);
	olderThanTheMark.resolve({ viewed: {} });
	await written;
	expect(shownViewedFiles(WEB, read.getCurrentResult().data?.viewed)).toEqual({
		'a.ts': 'VIEWED'
	});
	stop();
});
