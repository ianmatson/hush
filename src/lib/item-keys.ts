import { toast } from 'svelte-sonner';
import { toggleSnooze, willRead, willWake, type ItemActions } from '$lib/item-toggles';
import type { KeyHandlers } from '$lib/keys.svelte';
import type { DashItem } from '$lib/shared/types';
import { isTracked } from '$lib/shared/view-projection';
import { untilTomorrow } from '$lib/snooze-menu';

export function itemKeys(items: DashItem[], actions: ItemActions): KeyHandlers {
	const ids = items.map((i) => i.id);
	const ifTracked = (act: () => unknown) => () => {
		if (items.length && items.every(isTracked)) act();
		else
			toast('Not in your views', {
				description:
					'Snooze, mute, and unread work only for items in your views. A new view needs a few seconds.'
			});
	};
	return {
		'dash.snooze': ifTracked(() => toggleSnooze(items, actions)),
		'dash.snoozeTomorrow': ifTracked(
			() => willWake(items) || actions.snooze(ids, untilTomorrow().choice)
		),
		'dash.mute': ifTracked(() => actions.toggleMute(ids)),
		'dash.read': ifTracked(() => actions.setRead(ids, willRead(items)))
	};
}
