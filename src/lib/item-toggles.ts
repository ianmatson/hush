import { UNTIL_NEW_ACTIVITY, type SnoozeChoice } from '$lib/shared/item-snooze';
import type { DashItem } from '$lib/shared/types';

export interface ItemActions {
	copyLinks(ids: string[]): unknown;
	snooze(ids: string[], choice: SnoozeChoice): unknown;
	unsnooze(ids: string[]): unknown;
	toggleMute(ids: string[]): unknown;
	setRead(ids: string[], read: boolean): unknown;
}

export const willWake = (items: Pick<DashItem, 'dismissed'>[]) => items.every((i) => i.dismissed);

export const willMute = (items: Pick<DashItem, 'muted'>[]) => !items.every((i) => i.muted);

export const willRead = (items: Pick<DashItem, 'unread'>[]) => items.some((i) => i.unread);

export function toggleSnooze(items: DashItem[], actions: Pick<ItemActions, 'snooze' | 'unsnooze'>) {
	const ids = items.map((i) => i.id);
	return willWake(items) ? actions.unsnooze(ids) : actions.snooze(ids, UNTIL_NEW_ACTIVITY);
}
