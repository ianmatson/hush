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

export function ago(iso: string | number): string {
	const t = typeof iso === 'number' ? iso : Date.parse(iso);
	const s = Math.round((t - now()) / 1000);
	const abs = Math.abs(s);
	if (abs < 45) return 'now';
	if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
	if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
	if (abs < 86400 * 7) return rtf.format(Math.round(s / 86400), 'day');
	return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const exactTime = (iso: string) =>
	new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Short duration since a time, e.g. "45m", "3h", "5d", "6w", "4mo". */
export function since(iso: string | number): string {
	const t = typeof iso === 'number' ? iso : Date.parse(iso);
	const m = Math.max(0, Math.round((now() - t) / 60_000));
	if (m < 60) return `${m}m`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h}h`;
	const d = Math.round(h / 24);
	if (d < 14) return `${d}d`;
	if (d < 60) return `${Math.round(d / 7)}w`;
	return `${Math.round(d / 30)}mo`;
}
