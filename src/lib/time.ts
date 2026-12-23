import { createSubscriber } from 'svelte/reactivity';

const TICK_MS = 30_000;

const onEachTick = createSubscriber((update) => {
	const timer = setInterval(update, TICK_MS);
	return () => clearInterval(timer);
});

function now(): number {
	onEachTick();
	return Date.now();
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'narrow' });
const formatter = (options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat(undefined, options);
const SHORT_DAY = formatter({ month: 'short', day: 'numeric' });
const LONG_DAY = formatter({ month: 'long', day: 'numeric' });
const WEEKDAY = formatter({ weekday: 'long' });
const CLOCK = formatter({ hour: 'numeric', minute: '2-digit' });
const DAY_AND_CLOCK = formatter({ weekday: 'short', hour: 'numeric', minute: '2-digit' });
const EXACT = formatter({ dateStyle: 'medium', timeStyle: 'short' });

export function ago(iso: string | number): string {
	const t = typeof iso === 'number' ? iso : Date.parse(iso);
	const s = Math.round((t - now()) / 1000);
	const abs = Math.abs(s);
	if (abs < 45) return 'now';
	if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
	if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
	if (abs < 86400 * 7) return rtf.format(Math.round(s / 86400), 'day');
	return SHORT_DAY.format(t);
}

const DAY_MS = 86_400_000;
export const dayOf = (at: number) => new Date(at).setHours(0, 0, 0, 0);

export function dayName(day: number): string {
	const daysAgo = Math.round((dayOf(now()) - day) / DAY_MS);
	if (daysAgo === 0) return 'Today';
	if (daysAgo === 1) return 'Yesterday';
	return (daysAgo < 7 ? WEEKDAY : LONG_DAY).format(day);
}

export const clockTime = (at: number) => CLOCK.format(at);
export const dayAndClock = (at: number) => DAY_AND_CLOCK.format(at);
export const exactTime = (iso: string | number) => EXACT.format(new Date(iso));

/** Short duration since a time, e.g. "45m", "3h", "5d", "6w", "4mo". */
export function since(iso: string | number): string {
	const t = typeof iso === 'number' ? iso : Date.parse(iso);
	const m = Math.max(1, Math.round((now() - t) / 60_000));
	if (m < 60) return `${m}m`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h}h`;
	const d = Math.round(h / 24);
	if (d < 14) return `${d}d`;
	if (d < 60) return `${Math.round(d / 7)}w`;
	return `${Math.round(d / 30)}mo`;
}
