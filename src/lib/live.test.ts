import { QueryObserver } from '@tanstack/svelte-query';
import { describe, expect, it, vi } from 'vitest';
import type { ItemsPatch } from './model/patch';
import type { ItemsResponse } from './model/present';

vi.mock('$app/environment', () => ({ browser: false }));
const api = vi.hoisted(() => ({ items: vi.fn() }));
vi.mock('$lib/api', () => ({ api, ApiError: class extends Error {} }));

const { showItems } = await import('./live.svelte');
const { itemsQuery, queryClient } = await import('./queries');

const answer = (revision: number) => ({ revision, rows: [] }) as unknown as ItemsResponse;

describe('showItems', () => {
	it('starts the first read again when a change arrives before its answer', async () => {
		const olderThanTheChange = Promise.withResolvers<ItemsResponse>();
		api.items.mockReturnValueOnce(olderThanTheChange.promise).mockResolvedValueOnce(answer(2));
		const list = new QueryObserver(queryClient, itemsQuery());
		const stop = list.subscribe(() => {});
		const shown = showItems({ from: 1, revision: 2 } as ItemsPatch);
		olderThanTheChange.resolve(answer(1));
		await shown;
		expect(list.getCurrentResult().data?.revision).toBe(2);
		stop();
	});
});
