import { UNTIL_NEW_ACTIVITY } from '$lib/item-actions';
import { keysOf } from '$lib/keys.svelte';
import { joinGroups, type MenuEntry } from '$lib/menu';
import { snoozeLabel, type SnoozeChoice } from '$lib/shared/item-snooze';
import { eventsAhead, type Snoozable } from '$lib/shared/snooze';

const HOUR_MS = 3_600_000;
const MORNING_HOUR = 9;

interface SnoozeOption {
	id: string;
	label: string;
	clock?: string;
	command?: string;
	choice: SnoozeChoice;
}

function morningIn(days: number): number {
	const day = new Date();
	day.setDate(day.getDate() + days);
	return day.setHours(MORNING_HOUR, 0, 0, 0);
}

const daysToMonday = () => (8 - new Date().getDay()) % 7 || 7;

const clockOf = (at: number, weekday?: 'short') =>
	new Date(at).toLocaleString(undefined, { weekday, hour: 'numeric', minute: '2-digit' });

const forHours = (hours: number): SnoozeOption => {
	const until = Date.now() + hours * HOUR_MS;
	return {
		id: `${hours}h`,
		label: hours === 1 ? 'For 1 hour' : `For ${hours} hours`,
		clock: clockOf(until),
		choice: { until }
	};
};

const untilMorning = (id: string, label: string, days: number): SnoozeOption => {
	const until = morningIn(days);
	return { id, label, clock: clockOf(until, 'short'), choice: { until } };
};

export const untilTomorrow = (): SnoozeOption => ({
	...untilMorning('tomorrow', 'Until tomorrow', 1),
	command: 'dash.snoozeTomorrow'
});

export function snoozeOptions(items: Snoozable[]): SnoozeOption[][] {
	const activity = {
		id: 'activity',
		label: snoozeLabel(UNTIL_NEW_ACTIVITY),
		command: 'dash.snooze',
		choice: UNTIL_NEW_ACTIVITY
	};
	const mondayIsTomorrow = daysToMonday() === 1;
	const times = [
		forHours(1),
		forHours(3),
		untilTomorrow(),
		...(mondayIsTomorrow ? [] : [untilMorning('monday', 'Until next week', daysToMonday())])
	];
	const events = eventsAhead(items).map(({ id: event }) => ({
		id: event,
		label: snoozeLabel({ event }),
		choice: { event }
	}));
	return [[activity], times, events];
}

export const snoozeMenu = (
	items: Snoozable[],
	pick: (choice: SnoozeChoice) => unknown
): MenuEntry[] =>
	joinGroups(
		snoozeOptions(items).map((group) =>
			group.map((o) => ({
				type: 'item',
				key: `snooze-${o.id}`,
				label: o.label,
				detail: o.clock,
				shortcut: o.command && keysOf(o.command)[0],
				run: () => void pick(o.choice)
			}))
		)
	);
