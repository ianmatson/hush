import type { SwipeSide } from '$lib/components/app/swipe-row.svelte';
import { toggleSnooze, type ItemActions } from '$lib/item-toggles';
import type { DashItem } from '$lib/shared/types';
import { inYourViews } from '$lib/shared/view-projection';
import AlarmClock from '@lucide/svelte/icons/alarm-clock';
import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
import BellOff from '@lucide/svelte/icons/bell-off';
import Mail from '@lucide/svelte/icons/mail';
import MailOpen from '@lucide/svelte/icons/mail-open';

const SIDES: Record<string, (i: DashItem, actions: ItemActions) => SwipeSide> = {
	snooze: (i, actions) => ({
		label: i.dismissed ? 'Wake up' : 'Snooze',
		icon: i.dismissed ? AlarmClockOff : AlarmClock,
		tone: 'bg-signal-review text-background',
		leaves: true,
		run: () => toggleSnooze([i], actions)
	}),
	mute: (i, actions) => ({
		label: i.muted ? 'Unmute' : 'Mute',
		icon: BellOff,
		tone: 'bg-muted-foreground text-background',
		leaves: true,
		run: () => actions.toggleMute([i.id])
	}),
	read: (i, actions) => ({
		label: i.unread ? 'Read' : 'Unread',
		icon: i.unread ? MailOpen : Mail,
		tone: 'bg-primary text-primary-foreground',
		leaves: false,
		run: () => actions.setRead([i.id], !!i.unread)
	})
};

export const swipeSide = (action: string | undefined, i: DashItem, actions: ItemActions) =>
	(inYourViews(i) && SIDES[action ?? '']?.(i, actions)) || null;
