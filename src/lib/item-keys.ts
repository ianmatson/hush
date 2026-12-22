import { toast } from 'svelte-sonner';
import { toggleSnooze, willRead, willWake, type ItemActions } from '$lib/item-toggles';
import type { KeyHandlers } from '$lib/keys.svelte';
import type { DashItem } from '$lib/shared/types';
import { untilTomorrow } from '$lib/snooze-menu';

export function itemKeys(items: DashItem[], actions: ItemActions): KeyHandlers {
	const ids = items.map((i) => i.id);
	const ifInYourViews = (act: () => unknown) => () => {
		if (items.length) act();
		else
			toast('Not in your views', {
				description: 'Snooze, mute, and unread work only for items in your views.'
			});
	};
	return {
		'dash.snooze': ifInYourViews(() => toggleSnooze(items, actions)),
		'dash.snoozeTomorrow': ifInYourViews(
			() => willWake(items) || actions.snooze(ids, untilTomorrow().choice)
		),
		'dash.mute': ifInYourViews(() => actions.toggleMute(ids)),
		'dash.read': ifInYourViews(() => actions.setRead(ids, willRead(items)))
	};
}
