import { KEEP_CLOSED_HOURS } from './closed-items';
import { validateDash } from './dashboard';
import { MAX_VIEW_SEARCHES, MAX_VIEW_SECTIONS, MAX_VIEWS, validateViews } from './item-views';
import {
	markQueries,
	MAX_CATEGORIES,
	MAX_CATEGORY_GROUPS,
	validateCategoryGroups
} from './categories';
import { MAX_SMART_CONDITIONS, smartConditions } from './decisions';
import { MENUS_VERSION, validateMenus } from './menus';
import { validateSwipe } from './swipe';
import { validateRows } from './row-parts';
import { TABLE_COLUMNS, validateRowLayout, validateTableColumns } from './row-layout';
import { validateOpenItems } from './open-items';
import { validateKeys } from './keymap';
import { validateQuietHours } from './quiet';
import { PUSH_FACTS, validatePushFacts } from './push-facts';
import {
	DIGEST_MINUTES,
	validateClearNotifications,
	validateDigestMinutes,
	validatePushLimit,
	validatePushRepeat
} from './push-policy';
import { DEFAULT_SETTINGS } from './settings';
import type { Settings } from './types';

/**
 * Every setting, for the settings.json editor and the docs: one entry per key (and per key of
 * the `dash` and `menus` groups). `page` is where the UI shows it.
 */
export type SettingsPageId =
	'appearance' | 'views' | 'categories' | 'notifications' | 'shortcuts' | 'account' | 'json';

export interface SettingsPage {
	label: string;
	href: string;
	description: string;
	keywords: string[];
	parent?: SettingsPageId;
}

export const SETTINGS_PAGES: Record<SettingsPageId, SettingsPage> = {
	appearance: {
		label: 'Appearance',
		href: '/settings/appearance',
		description: 'The theme, the lists, and the browser tab.',
		keywords: [
			'theme',
			'dark',
			'light',
			'mode',
			'rows',
			'table',
			'cards',
			'columns',
			'tab',
			'badge'
		]
	},
	views: {
		label: 'Views',
		href: '/settings/views',
		description: 'Your tabs, and the searches behind them.',
		keywords: ['views', 'searches', 'sources', 'tracked', 'teams', 'dashboards', 'filters', 'start']
	},
	categories: {
		label: 'Categories',
		href: '/settings/categories',
		description: 'Your own ways to sort pull requests and issues.',
		keywords: [
			'categories',
			'groups',
			'rules',
			'labels',
			'effort',
			'impact',
			'feeds',
			'smart',
			'jev'
		]
	},
	notifications: {
		label: 'Notifications',
		href: '/settings/notifications',
		description: 'What Hush tells you, where, and how often.',
		keywords: ['push', 'quiet', 'slack', 'devices', 'digest', 'alerts']
	},
	shortcuts: {
		label: 'Shortcuts',
		href: '/settings/shortcuts',
		description: 'The menu, the swipes, and the keys.',
		keywords: ['keyboard', 'keybindings', 'hotkeys', 'keys', 'menus', 'swipe', 'right-click']
	},
	account: {
		label: 'Account',
		href: '/settings/account',
		description: 'Your GitHub access, browsers, apps, and data.',
		keywords: [
			'token',
			'orgs',
			'webhooks',
			'sessions',
			'apps',
			'mcp',
			'assistant',
			'revoke',
			'export',
			'import',
			'delete',
			'sign out'
		]
	},
	json: {
		label: 'settings.json',
		href: '/settings/json',
		description: 'Every setting that you changed, as text.',
		keywords: ['json', 'settings.json', 'file', 'editor', 'config', 'raw'],
		parent: 'account'
	}
};

export interface SettingInfo {
	key: string;
	page: SettingsPageId;
	description: string;
}

export const SETTINGS_DOCS: SettingInfo[] = [
	{
		key: 'pushFacts',
		page: 'notifications',
		description: `What alerts you: a list of facts. ${PUSH_FACTS.map((f) => `"${f.id}" (${f.label.toLowerCase()})`).join(', ')}.`
	},
	{
		key: 'quietHours',
		page: 'notifications',
		description:
			'No alerts at these times: { "from": minutes after midnight, "to": minutes, "weekends": true or false, "timeZone": "Europe/London" }, or null for off.'
	},
	{
		key: 'pushRepeat',
		page: 'notifications',
		description:
			'When one PR or issue can alert you again. "once": not until you open Hush (or read it on GitHub). "reason": also when the reason changes, such as review requested → changes requested. "every": each update.'
	},
	{
		key: 'pushDigestMinutes',
		page: 'notifications',
		description: `Send alerts together, as one digest every this many minutes (${DIGEST_MINUTES.min} to ${DIGEST_MINUTES.max}), or null to send each one at once.`
	},
	{
		key: 'pushLimit',
		page: 'notifications',
		description:
			'After { "count" } alerts in { "minutes" }, the rest wait and go as one digest when the time is over. null: no limit.'
	},
	{
		key: 'pushWhileOpen',
		page: 'notifications',
		description:
			'Send alerts also while Hush is open and in use on a device. Off: what happens then shows only in Hush.'
	},
	{
		key: 'pushUrgentNow',
		page: 'notifications',
		description:
			'With smart decisions on: send an alert at once, also during a digest or over the limit, when the item’s text says it blocks something or is an incident. Quiet hours still hold it.'
	},
	{
		key: 'alertChannels.push',
		page: 'notifications',
		description: 'Send alerts as push notifications to your devices.'
	},
	{
		key: 'alertChannels.slack',
		page: 'notifications',
		description: 'Send alerts as Slack direct messages, when Slack is connected.'
	},
	{
		key: 'clearNotifications',
		page: 'notifications',
		description:
			'Remove Hush notifications from a device when you use Hush there: "open" all of them when Hush opens, "item" each one when you open its PR or issue, or "never".'
	},
	{
		key: 'smartDecisions',
		page: 'categories',
		description: `Hush asks Jev, a decision model, to read the title, labels, start of the description, and last 2 comments of your PRs and issues. Jev decides whether new comments need a reply from you, places PRs and issues in the categories that have a description, and checks the about: conditions of your category rules (up to ${MAX_SMART_CONDITIONS}).`
	},
	{
		key: 'views',
		page: 'views',
		description: `The views in the top bar, in order (up to ${MAX_VIEWS}). Each is { "id", "name", "searches": up to ${MAX_VIEW_SEARCHES} GitHub searches, "groupBy": none, role, status, repo, author, label, assignee, custom (the view's own "sections"), category:<group id>, or project:<owner>/<number>, "sections": optional, up to ${MAX_VIEW_SECTIONS} custom sections of { "name", "rule": a query }, "sort": optional { "by": turn, updated, created, waiting, comments, size, or title, "dir": asc or desc, "turnFirst": true to keep your turn first in each section }, "pushNew": optional, true to get alerts about new items, "keepClosed": optional, false to take merged and closed items out at once (else they stay ${KEEP_CLOSED_HOURS} hours at the end) }. @me is you; @team runs once per tracked team. A search without is:pr or is:issue finds both.`
	},
	{
		key: 'categoryGroups',
		page: 'categories',
		description: `Groups of categories for PRs and issues (up to ${MAX_CATEGORY_GROUPS}). Each is { "id", "name", "categories" }, with up to ${MAX_CATEGORIES} categories of { "id", "name", "color", "icon", "rule": a query, "description": for Jev }. An item gets one category from each group: the first whose rule matches, else the one Jev picks among the categories with a description, else none ("Not sorted").`
	},
	{
		key: 'dash.excludedTeams',
		page: 'views',
		description: '"org/team" slugs that @team skips.'
	},
	{
		key: 'dash.staleDays',
		page: 'json',
		description: 'An item whose turn is older than this many days is marked stale (1 to 60).'
	},
	{
		key: 'dash.hideOthersDrafts',
		page: 'views',
		description: 'Hide draft PRs that you did not open.'
	},
	{
		key: 'dash.hideBots',
		page: 'views',
		description:
			'Hide PRs and issues that bots opened, unless your review is requested or you are assigned.'
	},
	{
		key: 'menus.dash',
		page: 'shortcuts',
		description:
			'The right-click and “⋯” menu of PRs and issues: item ids in order; "sep" is a line.'
	},
	{
		key: 'swipe.dash',
		page: 'shortcuts',
		description: 'On touch screens: what a swipe on a PR or issue does, { "left": …, "right": … }.'
	},
	{
		key: 'rows.pr',
		page: 'appearance',
		description:
			'Parts to hide on pull request rows, such as ["threads", "labels"]. Parts: time, author, external, comments, size, stack, ci, review, threads, conflicts, draft, changes, categories, categoryNames, labels.'
	},
	{
		key: 'rows.issue',
		page: 'appearance',
		description:
			'Parts to hide on issue rows. Parts: time, author, external, comments, changes, categories, categoryNames, labels.'
	},
	{
		key: 'rowLayout',
		page: 'appearance',
		description:
			'How lists show each PR and issue: "cards" (several lines, with badges) or "table" (one line, in columns).'
	},
	{
		key: 'openItems',
		page: 'appearance',
		description:
			'What a click on a PR or issue in a list opens: "peek" (a panel next to the list) or "page" (a full page). Space always opens the peek, and F the full page.'
	},
	{
		key: 'tableColumns',
		page: 'appearance',
		description: `The columns of the table layout, such as ["reason", "time"]. Columns: ${TABLE_COLUMNS.map((c) => c.id).join(', ')}.`
	},
	{
		key: 'keys',
		page: 'shortcuts',
		description:
			'Keyboard shortcuts you changed: { "command id": ["key", …] }, for example { "dash.snooze": ["d"] }. [] turns a shortcut off. Keys: "j", "Shift+j", "Mod+k" (⌘ or Ctrl), "Enter", "Space", "?".'
	}
];

/** Settings that are objects of their own settings (a change to one key keeps the others). */
const GROUP_KEYS = [
	'dash',
	'menus',
	'swipe',
	'rows',
	'alertChannels'
] as const satisfies readonly (keyof Settings)[];
type SettingsGroupKey = (typeof GROUP_KEYS)[number];
const GROUPS = new Set<keyof Settings>(GROUP_KEYS);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export type SettingsPatch = {
	[K in keyof Settings]?: K extends SettingsGroupKey ? Partial<Settings[K]> : Settings[K];
};

export function defaultOf(settingKey: string): unknown {
	const [top, groupKey] = settingKey.split('.');
	const value = (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[top];
	return groupKey ? (value as Record<string, unknown>)[groupKey] : value;
}

/**
 * Only what differs from the defaults: what Hush stores, what settings.json shows, and what a
 * settings file has. A new default then applies to everyone who did not change that setting.
 */
export function settingsOverrides(s: Settings): Partial<Settings> {
	const out: Record<string, unknown> = {};
	for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
		const v = s[k];
		const d = DEFAULT_SETTINGS[k];
		if (GROUPS.has(k)) {
			const group = Object.fromEntries(
				Object.entries(v as object).filter(
					([sub, x]) => sub !== 'v' && !same(x, (d as Record<string, unknown>)[sub])
				)
			);
			if (Object.keys(group).length)
				out[k] = k === 'menus' ? { ...group, v: MENUS_VERSION } : group;
		} else if (!same(v, d)) out[k] = v;
	}
	return out as Partial<Settings>;
}

/** Put a patch on settings: groups keep the keys the patch does not have. */
export function mergeSettings(base: Settings, patch: SettingsPatch): Settings {
	const next = { ...base } as Record<string, unknown>;
	for (const [k, v] of Object.entries(patch))
		next[k] = GROUPS.has(k as keyof Settings)
			? { ...(base[k as keyof Settings] as object), ...(v as object) }
			: v;
	return next as unknown as Settings;
}

function changedGroupKeys(base: object, next: object): object {
	const was = base as Record<string, unknown>;
	return Object.fromEntries(Object.entries(next).filter(([key, value]) => !same(value, was[key])));
}

export function settingsChanges(base: Partial<Settings>, next: Partial<Settings>): SettingsPatch {
	const changes: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(next)) {
		const was = base[key as keyof Settings];
		if (same(value, was)) continue;
		changes[key] =
			GROUPS.has(key as keyof Settings) && was
				? changedGroupKeys(was as object, value as object)
				: value;
	}
	return changes as SettingsPatch;
}

const bool = (k: string) => (v: unknown) =>
	typeof v === 'boolean' ? null : `"${k}" must be true or false.`;
function validateAlertChannels(v: unknown): string | null {
	const channels = v as Record<string, unknown> | null;
	if (!channels || typeof channels !== 'object' || Array.isArray(channels))
		return '"alertChannels" must be { "push": true or false, "slack": true or false }.';
	for (const channel of ['push', 'slack'])
		if (typeof channels[channel] !== 'boolean')
			return `"alertChannels.${channel}" must be true or false.`;
	return null;
}

const CHECKS: Record<keyof Settings, (v: unknown) => string | null> = {
	pushFacts: validatePushFacts,
	quietHours: validateQuietHours,
	pushRepeat: validatePushRepeat,
	pushDigestMinutes: validateDigestMinutes,
	pushLimit: validatePushLimit,
	pushWhileOpen: bool('pushWhileOpen'),
	pushUrgentNow: bool('pushUrgentNow'),
	alertChannels: validateAlertChannels,
	smartDecisions: bool('smartDecisions'),
	clearNotifications: validateClearNotifications,
	views: validateViews,
	dash: validateDash,
	categoryGroups: validateCategoryGroups,
	menus: validateMenus,
	keys: validateKeys,
	swipe: validateSwipe,
	rows: validateRows,
	rowLayout: validateRowLayout,
	openItems: validateOpenItems,
	tableColumns: validateTableColumns
};

/**
 * Check the keys of a patch (after mergeSettings, so a group is checked whole). Returns an
 * error message, or null.
 */
export function validateSettings(next: Settings, keys: string[]): string | null {
	for (const k of keys) {
		const check = CHECKS[k as keyof Settings];
		if (!check) return `Unknown setting "${k}".`;
		const err = check(next[k as keyof Settings]);
		if (err) return err;
		if (GROUPS.has(k as keyof Settings))
			for (const sub of Object.keys(next[k as keyof Settings] as object))
				if (sub !== 'v' && !SETTINGS_DOCS.some((d) => d.key === `${k}.${sub}`))
					return `Unknown setting "${k}.${sub}".`;
	}
	return keys.includes('categoryGroups') ? validateAboutConditions(next) : null;
}

export function validateAboutConditions(settings: Pick<Settings, 'categoryGroups'>): string | null {
	return smartConditions(markQueries(settings)).length > MAX_SMART_CONDITIONS
		? `Category rules can have up to ${MAX_SMART_CONDITIONS} different about: conditions.`
		: null;
}

/**
 * The settings file: `hush` is the format version; `settings` has only your changes.
 */
export interface SettingsFile {
	hush: 2;
	exportedAt: string;
	settings: Partial<Settings>;
}

export function settingsFile(settings: Settings, now = new Date()): SettingsFile {
	return { hush: 2, exportedAt: now.toISOString(), settings: settingsOverrides(settings) };
}

/**
 * The settings in an exported file, for the server to check and save in place of yours. Keys
 * Hush no longer has are dropped. A string is an error message.
 */
export function settingsFromFile(text: string): Partial<Settings> | string {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return 'This file is not JSON.';
	}
	const file = data as { hush?: unknown; settings?: unknown } | null;
	if (!file || typeof file !== 'object' || typeof file.settings !== 'object')
		return 'This is not a Hush settings file.';
	if (file.hush === 1) return 'This settings file is from an older Hush. Export it again.';
	if (file.hush !== 2) return 'This settings file is from a newer Hush.';
	const raw = (file.settings ?? {}) as Record<string, unknown>;
	const patch = Object.fromEntries(
		Object.keys(DEFAULT_SETTINGS)
			.filter((k) => raw[k] !== undefined)
			.map((k) => [k, raw[k]])
	) as Partial<Settings>;
	return Object.keys(patch).length ? patch : 'The file has no settings.';
}
