// Page title, favicon dot, and app badge from the notification counts. Preferences are per browser.

import type { AlertDTO, DashItem } from '$lib/shared/types';

export type CountSource = 'alerts' | 'unread' | 'prYou' | 'prTeam' | 'issueYou';
export type Counts = Record<CountSource, number>;
export type TitleCount = 'off' | 'total' | 'each';
export type IconMark = 'off' | 'dot' | 'number';
export type DotColor = 'red' | 'blue' | 'amber' | 'green';

export interface TabStatusPrefs {
	count: CountSource[];
	title: TitleCount;
	icon: IconMark;
	color: DotColor;
	badge: boolean;
}

export const SOURCES: { id: CountSource; label: string; short: string }[] = [
	{ id: 'alerts', label: 'New alerts', short: 'new' },
	{ id: 'unread', label: 'Unread items', short: 'unread' },
	{ id: 'prYou', label: 'Pull requests: your turn', short: 'PR' },
	{ id: 'prTeam', label: 'Pull requests: your team’s turn', short: 'team' },
	{ id: 'issueYou', label: 'Issues: your turn', short: 'issue' }
];

export const TITLE_COUNTS: { id: TitleCount; label: string }[] = [
	{ id: 'off', label: 'Nothing' },
	{ id: 'total', label: 'The total' },
	{ id: 'each', label: 'Each count' }
];

export const ICON_MARKS: { id: IconMark; label: string }[] = [
	{ id: 'off', label: 'Nothing' },
	{ id: 'dot', label: 'A dot' },
	{ id: 'number', label: 'The number' }
];

export const DOT_COLORS: Record<DotColor, string> = {
	red: '#ef4444',
	blue: '#4f7cff',
	amber: '#f59e0b',
	green: '#22c55e'
};

export const DEFAULT_PREFS: TabStatusPrefs = {
	count: ['alerts'],
	title: 'total',
	icon: 'number',
	color: 'red',
	badge: true
};

export const TAB_STATUS_KEY = 'hush:tab';

export function loadPrefs(): TabStatusPrefs {
	try {
		return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(TAB_STATUS_KEY) ?? '{}') };
	} catch {
		return DEFAULT_PREFS;
	}
}

export function savePrefs(prefs: TabStatusPrefs) {
	localStorage.setItem(TAB_STATUS_KEY, JSON.stringify(prefs));
	// Let the live component in this tab pick up the change.
	window.dispatchEvent(new CustomEvent(TAB_STATUS_KEY));
}

export const total = (counts: Counts, sources: CountSource[]) =>
	sources.reduce((sum, source) => sum + counts[source], 0);

export const countsAsUnread = (i: Pick<DashItem, 'unread' | 'dismissed' | 'views'>) =>
	!!i.unread && !i.dismissed && i.views.length > 0;

export const newAlertCount = (alerts: Pick<AlertDTO, 'sentAt'>[] | undefined, seenAt: number) =>
	alerts?.filter((a) => a.sentAt > seenAt).length ?? 0;

export interface TabStatus {
	titlePrefix: string;
	dot: string | null;
	dotCount: number | undefined;
	badge: number;
}

export function tabStatusOf(counts: Counts, prefs: TabStatusPrefs): TabStatus {
	const waiting = total(counts, prefs.count);
	return {
		titlePrefix: titlePrefix(counts, prefs),
		dot: prefs.icon !== 'off' && waiting ? DOT_COLORS[prefs.color] : null,
		dotCount: prefs.icon === 'number' ? waiting : undefined,
		badge: prefs.badge ? waiting : 0
	};
}

/** "(7)" or "(7 unread · 3 PR)"; empty when nothing counts. Parts follow the SOURCES order. */
export function titlePrefix(
	counts: Counts,
	{ count, title }: Pick<TabStatusPrefs, 'count' | 'title'>
): string {
	const waiting = total(counts, count);
	if (title === 'off' || !waiting) return '';
	if (title === 'total') return `(${waiting})`;
	const parts = SOURCES.filter((s) => count.includes(s.id) && counts[s.id]);
	return `(${parts.map((s) => `${counts[s.id]} ${s.short}`).join(' · ')})`;
}

/** Replace a previous "(…)" prefix on a title. */
export function withPrefix(title: string, prefix: string): string {
	const base = title.replace(/^\([^)]*\)\s*/, '');
	return prefix ? `${prefix} ${base}` : base;
}

/** The Hush bell, with a status dot when `dot` is a color, and the number in it when `count`. */
export function faviconSvg(dot: string | null, count?: number): string {
	const bell = `<rect width="512" height="512" rx="112" fill="#0a0a0a"/><path d="M256 120c-62 0-104 46-104 106v58l-30 50c-6 10 1 22 13 22h242c12 0 19-12 13-22l-30-50v-58c0-60-42-106-104-106z" fill="none" stroke="#fafafa" stroke-width="30" stroke-linejoin="round"/><path d="M214 392c8 20 24 32 42 32s34-12 42-32" fill="none" stroke="#fafafa" stroke-width="30" stroke-linecap="round"/>`;
	// Big enough to read at 16 px, with a dark ring so it stands out on any tab color.
	// A number needs a bigger dot to read at 16 px.
	const label = count ? (count > 9 ? '9+' : String(count)) : '';
	const mark = !dot
		? ''
		: label
			? `<circle cx="340" cy="172" r="164" fill="${dot}" stroke="#0a0a0a" stroke-width="28"/><text x="340" y="172" dy="0.35em" text-anchor="middle" font-family="-apple-system,system-ui,Segoe UI,Roboto,sans-serif" font-weight="700" font-size="${label.length > 1 ? 196 : 250}" fill="#fff">${label}</text>`
			: `<circle cx="384" cy="128" r="104" fill="${dot}" stroke="#0a0a0a" stroke-width="32"/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${bell}${mark}</svg>`;
}

export const faviconHref = (dot: string | null, count?: number) =>
	`data:image/svg+xml,${encodeURIComponent(faviconSvg(dot, count))}`;
