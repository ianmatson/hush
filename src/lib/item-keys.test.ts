import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNTIL_NEW_ACTIVITY } from './shared/item-snooze';
import { SEARCH_VIEW_ID } from './shared/item-views';
import type { DashItem } from './shared/types';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const { toast } = await import('svelte-sonner');
const { itemKeys } = await import('./item-keys');

const item = (id: string, extra: Partial<DashItem> = {}) =>
	({
		id,
		dismissed: false,
		muted: false,
		unread: false,
		views: ['mine'],
		retainedIn: [],
		...extra
	}) as DashItem;
const onlyFound = item('found', { views: [SEARCH_VIEW_ID] });

const actions = {
	copyLinks: vi.fn(),
	snooze: vi.fn(),
	unsnooze: vi.fn(),
	toggleMute: vi.fn(),
	setRead: vi.fn()
};

const press = (command: string, ...items: DashItem[]) => itemKeys(items, actions)[command]?.();

describe('itemKeys', () => {
	beforeEach(() => vi.clearAllMocks());

	it('snoozes the items, and wakes them when all of them are away', () => {
		press('dash.snooze', item('a'), item('b', { dismissed: true }));
		expect(actions.snooze).toHaveBeenCalledWith(['a', 'b'], UNTIL_NEW_ACTIVITY);
		press('dash.snooze', item('b', { dismissed: true }));
		expect(actions.unsnooze).toHaveBeenCalledWith(['b']);
	});

	it('snoozes until tomorrow only what is in the list', () => {
		press('dash.snoozeTomorrow', item('a', { dismissed: true }));
		expect(actions.snooze).not.toHaveBeenCalled();
		press('dash.snoozeTomorrow', item('a'));
		expect(actions.snooze).toHaveBeenCalledWith(['a'], { until: expect.any(Number) });
	});

	it('marks as read when one of the items is unread', () => {
		press('dash.read', item('a'), item('b', { unread: true }));
		expect(actions.setRead).toHaveBeenCalledWith(['a', 'b'], true);
		press('dash.read', item('a'));
		expect(actions.setRead).toHaveBeenCalledWith(['a'], false);
	});

	it('says why nothing happens for an item outside your views', () => {
		press('dash.mute');
		press('dash.snooze', onlyFound);
		press('dash.read', item('a'), onlyFound);
		expect(actions.toggleMute).not.toHaveBeenCalled();
		expect(actions.snooze).not.toHaveBeenCalled();
		expect(actions.setRead).not.toHaveBeenCalled();
		expect(toast).toHaveBeenCalledTimes(3);
		expect(toast).toHaveBeenCalledWith('Not in your views', expect.anything());
	});

	it('works on a found item that is also in one of your views', () => {
		press('dash.mute', item('a', { views: ['mine', SEARCH_VIEW_ID] }));
		press('dash.mute', item('b', { views: [SEARCH_VIEW_ID], retainedIn: ['mine'] }));
		expect(actions.toggleMute.mock.calls).toEqual([[['a']], [['b']]]);
	});
});
