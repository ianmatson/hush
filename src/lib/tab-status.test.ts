import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	DEFAULT_PREFS,
	DOT_COLORS,
	TAB_STATUS_KEY,
	countsAsUnread,
	faviconSvg,
	loadPrefs,
	newAlertCount,
	tabStatusOf,
	titlePrefix,
	total,
	withPrefix,
	type Counts,
	type TabStatusPrefs
} from './tab-status';

const counts: Counts = { alerts: 0, unread: 7, prYou: 3, prTeam: 8, issueYou: 0 };

describe('title', () => {
	it('sums the chosen counts', () => {
		expect(total(counts, ['unread', 'prYou', 'issueYou'])).toBe(10);
		expect(titlePrefix(counts, { count: ['unread', 'prYou'], title: 'total' })).toBe('(10)');
		expect(titlePrefix({ ...counts, alerts: 4 }, DEFAULT_PREFS)).toBe('(4)');
	});

	it('names each count, in one order, and skips zeros', () => {
		const each = { count: ['prTeam', 'unread', 'prYou', 'issueYou'], title: 'each' } as const;
		expect(titlePrefix(counts, { ...each, count: [...each.count] })).toBe(
			'(7 unread · 3 PR · 8 team)'
		);
		expect(titlePrefix({ ...counts, alerts: 2 }, { count: ['alerts'], title: 'each' })).toBe(
			'(2 new)'
		);
	});

	it('adds nothing when it is off or nothing waits', () => {
		expect(titlePrefix(counts, { count: ['unread'], title: 'off' })).toBe('');
		expect(titlePrefix(counts, DEFAULT_PREFS)).toBe('');
	});

	it('replaces an old prefix instead of stacking', () => {
		expect(withPrefix('(3) Pull requests · Hush', '(5)')).toBe('(5) Pull requests · Hush');
		expect(withPrefix('(3) Hush', '')).toBe('Hush');
		expect(withPrefix('Hush', '(1)')).toBe('(1) Hush');
	});
});

describe('tab icon', () => {
	it('draws a dot only when asked', () => {
		expect(faviconSvg(null)).not.toContain('<circle');
		expect(faviconSvg(null, 3)).not.toContain('<circle');
		expect(faviconSvg('#ef4444')).toContain('fill="#ef4444"');
	});

	it('puts the number in the dot, up to 9+', () => {
		expect(faviconSvg('#f00', 3)).toContain('>3</text>');
		expect(faviconSvg('#f00', 12)).toContain('>9+</text>');
		expect(faviconSvg('#f00')).not.toContain('<text');
	});
});

describe('tabStatusOf', () => {
	const prefs: TabStatusPrefs = {
		count: ['alerts', 'prYou'],
		title: 'total',
		icon: 'number',
		color: 'blue',
		badge: true
	};

	it('shows one count in the title, on the icon, and on the app', () => {
		expect(tabStatusOf(counts, prefs)).toEqual({
			titlePrefix: '(3)',
			dot: DOT_COLORS.blue,
			dotCount: 3,
			badge: 3
		});
	});

	it('shows no dot when nothing waits, and no number for a plain dot', () => {
		expect(tabStatusOf({ ...counts, prYou: 0 }, prefs).dot).toBeNull();
		expect(tabStatusOf(counts, { ...prefs, icon: 'dot' }).dotCount).toBeUndefined();
	});

	it('shows nothing where it is off', () => {
		const off: TabStatusPrefs = { ...prefs, title: 'off', icon: 'off', badge: false };
		expect(tabStatusOf(counts, off)).toMatchObject({ titlePrefix: '', dot: null, badge: 0 });
	});
});

describe('saved choices', () => {
	const store = new Map<string, string>();
	vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null });
	afterEach(() => store.clear());

	it('fall back to the defaults, one by one', () => {
		expect(loadPrefs()).toEqual(DEFAULT_PREFS);
		store.set(TAB_STATUS_KEY, JSON.stringify({ color: 'green' }));
		expect(loadPrefs()).toEqual({ ...DEFAULT_PREFS, color: 'green' });
		store.set(TAB_STATUS_KEY, 'not json');
		expect(loadPrefs()).toEqual(DEFAULT_PREFS);
	});
});

describe('what counts', () => {
	it('counts an item as unread only while it is in the list', () => {
		expect(countsAsUnread({ unread: true, dismissed: false, views: ['mine'] })).toBe(true);
		expect(countsAsUnread({ unread: false, dismissed: false, views: ['mine'] })).toBe(false);
		expect(countsAsUnread({ unread: true, dismissed: true, views: ['mine'] })).toBe(false);
		expect(countsAsUnread({ unread: true, dismissed: false, views: [] })).toBe(false);
	});

	it('counts the alerts sent after you last opened the history', () => {
		const alerts = [{ sentAt: 100 }, { sentAt: 200 }, { sentAt: 300 }];
		expect(newAlertCount(alerts, 200)).toBe(1);
		expect(newAlertCount(alerts, 0)).toBe(3);
		expect(newAlertCount(undefined, 0)).toBe(0);
	});
});
