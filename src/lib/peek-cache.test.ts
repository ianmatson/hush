import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Fingerprint } from '$lib/model/sources';
import type { DashItem, PeekDTO } from '$lib/shared/types';

vi.mock('$app/environment', () => ({ browser: false }));
vi.mock('$lib/api', () => ({ api: {}, ApiError: class extends Error {} }));

const { keys, queryClient } = await import('./queries');
const { refreshItemDetails, refreshOutdatedPeeks } = await import('./peek-cache');

const isInvalidated = (queryKey: readonly unknown[]) =>
	queryClient.getQueryState(queryKey)?.isInvalidated;

beforeEach(() => queryClient.clear());

describe('refreshItemDetails', () => {
	it('marks what can change about one item as out of date, but not the files of a commit', async () => {
		const details = [
			keys.peek('acme/web', 7),
			keys.reviewThreads('acme/web', 7),
			keys.pullViewed('acme/web', 7)
		];
		const files = keys.pullFiles('acme/web', 7, 'main', 'abc123');
		const otherPeek = keys.peek('acme/web', 8);
		for (const queryKey of [...details, files, otherPeek]) queryClient.setQueryData(queryKey, {});
		await refreshItemDetails('acme/web', 7);
		expect(details.map(isInvalidated)).toEqual([true, true, true]);
		expect([files, otherPeek].map(isInvalidated)).toEqual([false, false]);
	});
});

describe('refreshOutdatedPeeks', () => {
	const version = {
		updatedAt: '2026-10-01T00:00:00Z',
		ci: 'PENDING',
		mergeable: 'MERGEABLE',
		openThreads: 1
	} as const;
	const opened = (number: number, over: Partial<Fingerprint> = {}) =>
		queryClient.setQueryData(keys.peek('acme/web', number), {
			repo: 'acme/web',
			number,
			fingerprint: { id: `node-${number}`, ...version, ...over }
		} as PeekDTO);
	const row = (number: number, over: Partial<DashItem> = {}) =>
		({ itemId: `node-${number}`, ...version, ...over }) as DashItem;
	const outdated = (number: number) => isInvalidated(keys.peek('acme/web', number));

	it('reads an item again when the list has a newer version of it', () => {
		for (const number of [6, 7, 8, 9]) opened(number);
		refreshOutdatedPeeks([
			row(6, { openThreads: 0 }),
			row(7, { updatedAt: '2026-10-01T00:01:00Z' }),
			row(8, { ci: 'SUCCESS' }),
			row(9)
		]);
		expect([6, 7, 8, 9].map(outdated)).toEqual([true, true, true, false]);
	});

	it('keeps an item that it read after the list, and one that is in no list', () => {
		opened(7, { updatedAt: '2026-10-01T00:01:00Z' });
		opened(8);
		refreshOutdatedPeeks([row(7, { ci: 'SUCCESS' })]);
		expect([7, 8].map(outdated)).toEqual([false, false]);
	});
});
