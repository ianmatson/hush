import { describe, expect, it, vi } from 'vitest';
import { UNTIL_NEW_ACTIVITY } from '$lib/shared/item-snooze';
import type { DashItem } from '$lib/shared/types';
import { toggleSnooze, willMute, willRead } from './item-toggles';

const item = (id: string, now: Partial<DashItem> = {}) =>
	({ id, dismissed: false, muted: false, unread: false, ...now }) as DashItem;

describe('a toggle on more than one item', () => {
	it('wakes them only when all of them sleep', () => {
		const actions = { snooze: vi.fn(), unsnooze: vi.fn() };
		const asleep = item('a', { dismissed: true });
		toggleSnooze([asleep, item('b')], actions);
		expect(actions.snooze).toHaveBeenCalledWith(['a', 'b'], UNTIL_NEW_ACTIVITY);
		toggleSnooze([asleep], actions);
		expect(actions.unsnooze).toHaveBeenCalledWith(['a']);
	});

	it('mutes them unless all of them are muted', () => {
		const muted = item('a', { muted: true });
		expect(willMute([muted, item('b')])).toBe(true);
		expect(willMute([muted])).toBe(false);
	});

	it('marks them as read when one of them is unread', () => {
		const unread = item('a', { unread: true });
		expect(willRead([unread, item('b')])).toBe(true);
		expect(willRead([item('b')])).toBe(false);
	});
});
