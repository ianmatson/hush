import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CategoryGroup, DashItem } from '$lib/shared/types';
import type { ItemsResponse } from '$lib/model/present';

vi.mock('$app/environment', () => ({ browser: false }));
vi.mock('svelte-sonner', () => ({
	toast: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() })
}));
vi.mock('$lib/api', () => ({
	ApiError: class extends Error {},
	api: {
		snoozeItems: vi.fn(),
		muteItems: vi.fn(),
		unsnoozeItems: vi.fn(),
		seen: vi.fn(),
		unseen: vi.fn(),
		pinItems: vi.fn(),
		recheck: vi.fn()
	}
}));

const { api } = await import('$lib/api');
const { keys, queryClient } = await import('./queries');
const { markItemsSeen, pinItems, setItemsRead, snoozeItems, toggleMuteItems, unsnoozeItems } =
	await import('./item-actions');
const { undo } = await import('./undo.svelte');

const failing = () => Promise.reject(new Error('GitHub is down'));

const item = (id: string, extra: Partial<DashItem> = {}) =>
	({
		id,
		itemId: `node-${id}`,
		revision: 1,
		views: ['mine'],
		retainedIn: [],
		kind: 'pr',
		updatedAt: '2026-10-01T00:00:00Z',
		unread: true,
		dismissed: false,
		muted: false,
		...extra
	}) as DashItem;

const cachedItem = (id: string) =>
	queryClient.getQueryData<ItemsResponse>(keys.items)?.rows.find((i) => i.id === id);

describe('optimistic item actions', () => {
	beforeEach(() => {
		queryClient.clear();
		queryClient.setQueryData(keys.items, {
			rows: [item('a'), item('b')]
		} as unknown as ItemsResponse);
	});

	it('restores a snoozed item when the server refuses', async () => {
		vi.mocked(api.snoozeItems).mockImplementation(failing);
		await snoozeItems(['a'], {});
		expect(cachedItem('a')).toEqual(item('a'));
	});

	it('restores a muted item when the server refuses', async () => {
		vi.mocked(api.muteItems).mockImplementation(failing);
		await toggleMuteItems(['a']);
		expect(cachedItem('a')).toMatchObject({ dismissed: false, muted: false });
	});

	it('restores unread state when marking read fails', async () => {
		vi.mocked(api.seen).mockImplementation(failing);
		await setItemsRead(['a'], true);
		expect(cachedItem('a')).toMatchObject({ unread: true });
	});

	it('leaves other items alone when one action fails', async () => {
		vi.mocked(api.snoozeItems).mockImplementation(failing);
		const snoozing = snoozeItems(['a'], {});
		await Promise.resolve();
		queryClient.setQueryData<ItemsResponse>(keys.items, (old) =>
			old ? { ...old, rows: old.rows.map((x) => (x.id === 'b' ? { ...x, muted: true } : x)) } : old
		);
		await snoozing;
		expect(cachedItem('b')).toMatchObject({ muted: true });
	});

	it('keeps a later read when an earlier snooze fails', async () => {
		let rejectSnooze: (err: Error) => void = () => {};
		vi.mocked(api.snoozeItems).mockClear();
		vi.mocked(api.snoozeItems).mockImplementation(
			() => new Promise((_, reject) => (rejectSnooze = reject))
		);
		vi.mocked(api.seen).mockResolvedValue(undefined as never);
		const snoozing = snoozeItems(['a'], {});
		await vi.waitFor(() => expect(api.snoozeItems).toHaveBeenCalled());
		await setItemsRead(['a'], true);
		rejectSnooze(new Error('GitHub is down'));
		await snoozing;
		expect(cachedItem('a')).toMatchObject({ unread: false, dismissed: false });
	});

	it('keeps the change when the server accepts it', async () => {
		vi.mocked(api.snoozeItems).mockResolvedValue(undefined as never);
		await snoozeItems(['a'], {});
		expect(cachedItem('a')).toMatchObject({ dismissed: true });
	});
});

describe('undo', () => {
	const accepted = () => Promise.resolve(undefined as never);
	const show = (...rows: DashItem[]) =>
		queryClient.setQueryData(keys.items, { rows } as unknown as ItemsResponse);

	beforeEach(() => {
		while (undo.last) undo.last();
		queryClient.clear();
		for (const call of Object.values(api)) vi.mocked(call).mockReset().mockImplementation(accepted);
	});

	it('takes back the last action, then the one before', async () => {
		show(item('a'), item('b'));
		await snoozeItems(['a'], {});
		await toggleMuteItems(['b']);

		undo.last?.();
		await vi.waitFor(() => expect(cachedItem('b')).toEqual(item('b')));
		expect(cachedItem('a')).toMatchObject({ dismissed: true });

		undo.last?.();
		await vi.waitFor(() => expect(cachedItem('a')).toEqual(item('a')));
		expect(undo.last).toBeUndefined();
	});

	it('takes back a change that showed no toast', async () => {
		show(item('a'));
		await setItemsRead(['a'], true);
		expect(cachedItem('a')).toMatchObject({ unread: false });
		undo.last?.();
		await vi.waitFor(() => expect(cachedItem('a')).toMatchObject({ unread: true }));
	});

	it('sends each item back to where it was', async () => {
		const untilReview = { event: 'review' } as const;
		show(
			item('snoozed', { dismissed: true, snooze: untilReview }),
			item('muted', { dismissed: true, muted: true })
		);
		await unsnoozeItems(['snoozed', 'muted']);
		undo.last?.();
		await vi.waitFor(() =>
			expect(cachedItem('snoozed')).toMatchObject({ dismissed: true, snooze: untilReview })
		);
		expect(api.snoozeItems).toHaveBeenCalledWith(['node-snoozed'], untilReview);
		expect(api.muteItems).toHaveBeenCalledWith(['node-muted']);
	});

	it('gives each item its earlier category', async () => {
		const effort = {
			id: 'effort',
			name: 'Effort',
			categories: [
				{ id: 'low', name: 'Low' },
				{ id: 'high', name: 'High' }
			]
		} as CategoryGroup;
		show(
			item('a', { categories: ['low'] }),
			item('b', { categories: ['high'], pinnedCategories: ['high'] })
		);
		await pinItems(['a', 'b'], { group: 'effort', category: 'low' }, [effort]);
		expect(cachedItem('b')).toMatchObject({ categories: ['low'], pinnedCategories: ['low'] });

		undo.last?.();
		await vi.waitFor(() => expect(cachedItem('b')).toMatchObject({ categories: ['high'] }));
		expect(api.pinItems).toHaveBeenCalledWith(['node-a'], { group: 'effort', category: null });
		expect(api.pinItems).toHaveBeenCalledWith(['node-b'], { group: 'effort', category: 'high' });
	});

	it('waits for the answer to an action before it takes it back', async () => {
		show(item('a'));
		let answer: () => void = () => {};
		vi.mocked(api.snoozeItems).mockImplementation(
			() => new Promise((resolve) => (answer = () => resolve(undefined as never)))
		);
		const snoozing = snoozeItems(['a'], {});
		await vi.waitFor(() => expect(api.snoozeItems).toHaveBeenCalled());
		undo.last?.();
		await new Promise((resolve) => setTimeout(resolve));
		expect(api.unsnoozeItems).not.toHaveBeenCalled();

		answer();
		await snoozing;
		await vi.waitFor(() => expect(cachedItem('a')).toEqual(item('a')));
		expect(api.unsnoozeItems).toHaveBeenCalledWith(['node-a']);
	});

	it('leaves the item as it is on the server when the undo is refused', async () => {
		show(item('a'));
		await snoozeItems(['a'], {});
		vi.mocked(api.unsnoozeItems).mockImplementation(failing);
		undo.last?.();
		await vi.waitFor(() => expect(api.unsnoozeItems).toHaveBeenCalled());
		await vi.waitFor(() => expect(cachedItem('a')).toMatchObject({ dismissed: true }));
		expect(undo.last).toBeUndefined();
	});

	it('sends many items in parts that the server accepts', async () => {
		const many = Array.from({ length: 120 }, (_, n) => item(`i${n}`));
		show(...many);
		await toggleMuteItems(many.map((i) => i.id));
		const sizes = vi.mocked(api.muteItems).mock.calls.map(([ids]) => ids.length);
		expect(sizes).toEqual([50, 50, 20]);
	});

	it('has nothing to take back when the server refused the action', async () => {
		show(item('a'));
		vi.mocked(api.snoozeItems).mockImplementation(failing);
		await snoozeItems(['a'], {});
		expect(undo.last).toBeUndefined();
	});
});

describe('markItemsSeen', () => {
	const ciFails = { kind: 'ci', text: 'CI fails', tone: 'bad' } as const;

	beforeEach(() => {
		queryClient.clear();
		queryClient.setQueryData(keys.items, {
			rows: [
				item('new'),
				item('changed', { unread: false, changes: [ciFails] }),
				item('known', { unread: false })
			]
		} as unknown as ItemsResponse);
		vi.mocked(api.seen).mockReset();
	});

	it('tells the server only about items with news', async () => {
		vi.mocked(api.seen).mockResolvedValue(undefined as never);
		await markItemsSeen(['new', 'changed', 'known']);
		expect(cachedItem('new')).toMatchObject({ unread: false });
		expect(cachedItem('changed')).toMatchObject({ changes: [] });
		const sent = vi.mocked(api.seen).mock.calls.flatMap(([marks]) => marks);
		expect(sent.map(({ itemId }) => itemId)).toEqual(['node-new', 'node-changed']);
		await markItemsSeen(['new', 'changed', 'known']);
		expect(api.seen).toHaveBeenCalledTimes(1);
	});

	it('shows the news again when the server refuses', async () => {
		vi.mocked(api.seen).mockImplementation(failing);
		await markItemsSeen(['new', 'changed']);
		expect(cachedItem('new')).toMatchObject({ unread: true });
		expect(cachedItem('changed')).toMatchObject({ changes: [ciFails] });
	});
});
