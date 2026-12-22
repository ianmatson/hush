import { goto } from '$app/navigation';
import { willMute } from '$lib/item-actions';
import { buildMenu, type MenuAction, type MenuEntry } from '$lib/menu';
import { MENU_ICONS } from '$lib/menu-icons';
import { menuCommands } from '$lib/palette-groups';
import type { PaletteCommand, PaletteGroup } from '$lib/palette.svelte';
import type { Selection } from '$lib/selection.svelte';
import type { CategoryPin } from '$lib/shared/categories';
import { groupByOptions } from '$lib/shared/grouping';
import { itemPagePath } from '$lib/shared/item-page';
import type { SnoozeChoice } from '$lib/shared/item-snooze';
import { DEFAULT_MENUS, MENU_ITEMS } from '$lib/shared/menus';
import { SORT_BY, SORT_BY_ORDER, dirLabel, reversedSort, sortWithBy } from '$lib/shared/sorting';
import type { CategoryGroup, DashItem, DashProject, GroupBy, ViewSort } from '$lib/shared/types';
import { snoozeMenu } from '$lib/snooze-menu';
import AlarmClock from '@lucide/svelte/icons/alarm-clock';
import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
import CheckCheck from '@lucide/svelte/icons/check-check';
import Mail from '@lucide/svelte/icons/mail';
import Pencil from '@lucide/svelte/icons/pencil';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Rows3 from '@lucide/svelte/icons/rows-3';
import Sparkles from '@lucide/svelte/icons/sparkles';

export interface ItemContext {
	byId(id: string): DashItem | undefined;
	openGitHub(id: string): unknown;
	copyLinks(ids: string[]): unknown;
	snooze(ids: string[], choice: SnoozeChoice): unknown;
	unsnooze(ids: string[]): unknown;
	toggleMute(ids: string[]): unknown;
	setRead(ids: string[], read: boolean): unknown;
	readonly categoryGroups: CategoryGroup[];
	pinCategory(ids: string[], pin: CategoryPin): unknown;
}

/**
 * What the dashboard's menus and ⌘K commands act on. The component passes getters, so each call
 * reads the current list, groups, and selection.
 */
export interface ListContext extends ItemContext {
	readonly showSnoozed: boolean;
	readonly unreadCount: number;
	readonly groupBy: GroupBy;
	readonly hasSections: boolean;
	readonly editPath: string;
	setGroupBy(by: GroupBy): void;
	readonly sort: ViewSort;
	setSort(sort: ViewSort): void;
	readonly projects: DashProject[];
	/** The visible items' ids, in list order. */
	readonly order: string[];
	/** Your menu order (Settings → Shortcuts). */
	readonly menu: string[] | undefined;
	readonly sel: Selection;
	peek(i: DashItem): void;
	open(i: DashItem, url: string): void;
	markAllRead(): unknown;
	refresh(): unknown;
	toggleShowSnoozed(): void;
}

const MENU_ITEM = new Map(MENU_ITEMS.dash.map((item) => [item.id, item]));

function entry(
	id: string,
	run: () => unknown,
	now: Partial<Pick<MenuAction, 'label' | 'icon' | 'command'>> = {}
): MenuEntry {
	const { label = id, command } = MENU_ITEM.get(id) ?? {};
	return { type: 'item', key: id, label, icon: MENU_ICONS[id], command, run, ...now };
}

function categoryMenu(ctx: ItemContext, items: DashItem[], group: CategoryGroup): MenuEntry {
	const ids = items.map((i) => i.id);
	const pin = (category: string | null) => () =>
		void ctx.pinCategory(ids, { group: group.id, category });
	const pinned = items.some((i) =>
		group.categories.some((c) => i.pinnedCategories?.includes(c.id))
	);
	return {
		type: 'sub',
		key: `group-${group.id}`,
		label: group.name,
		icon: MENU_ICONS.categories,
		items: [
			...group.categories.map((c): MenuEntry => ({
				type: 'item',
				key: `category-${c.id}`,
				label: c.name,
				mark: { color: c.color, icon: c.icon },
				checked: items.every((i) => i.categories?.includes(c.id)),
				run: pin(c.id)
			})),
			...(pinned
				? [
						{ type: 'sep' as const, key: `group-${group.id}-sep` },
						entry(`group-${group.id}-auto`, pin(null), {
							label: 'Choose automatically',
							icon: Sparkles
						})
					]
				: [])
		]
	};
}

type EntryOf = (id: string) => MenuEntry | MenuEntry[] | null;

const itemsOf = (ctx: ItemContext, ids: string[]) => ids.flatMap((id) => ctx.byId(id) ?? []);

function itemEntries(ctx: ItemContext, ids: string[]): EntryOf {
	const one = ids.length === 1;
	const items = itemsOf(ctx, ids);

	const trackedEntry: EntryOf = (id) => {
		switch (id) {
			case 'categories':
				return ctx.categoryGroups
					.filter((group) => group.categories.length)
					.map((group) => categoryMenu(ctx, items, group));
			case 'snooze':
				return items.every((i) => i.dismissed)
					? entry(id, () => ctx.unsnooze(ids), {
							label: 'Wake up',
							icon: AlarmClockOff,
							command: 'dash.snooze'
						})
					: {
							type: 'sub',
							key: id,
							label: 'Snooze',
							sentence: true,
							icon: MENU_ICONS.snooze,
							items: snoozeMenu(items, (choice) => ctx.snooze(ids, choice))
						};
			case 'mute':
				return entry(id, () => ctx.toggleMute(ids), {
					label: willMute(items) ? 'Mute' : 'Unmute'
				});
			case 'read': {
				const unread = items.some((i) => i.unread);
				const now = unread ? {} : { label: 'Mark as unread', icon: Mail };
				return entry(id, () => ctx.setRead(ids, unread), now);
			}
		}
		return null;
	};

	return (id) => {
		if (id === 'copy')
			return entry(id, () => ctx.copyLinks(ids), one ? {} : { label: 'Copy links' });
		if (id === 'github') return one ? entry(id, () => ctx.openGitHub(ids[0])) : null;
		return items.length ? trackedEntry(id) : null;
	};
}

function listEntries(ctx: ListContext, ids: string[]): EntryOf {
	const items = itemsOf(ctx, ids);
	const one = items.length === 1 ? items[0] : null;
	const itemEntry = itemEntries(ctx, ids);

	const oneEntry = (i: DashItem, id: string): MenuEntry | null => {
		switch (id) {
			case 'peek':
				return entry(id, () => ctx.peek(i));
			case 'page':
				return entry(id, () => goto(itemPagePath(i.repo, i.number, i.kind)));
			case 'main':
				return i.actionUrl === i.url
					? null
					: entry(id, () => ctx.open(i, i.actionUrl), { label: i.actionLabel });
			case 'select':
				return entry(id, () => ctx.sel.toggle(i.id), {
					label: ctx.sel.has(i.id) ? 'Deselect' : 'Select'
				});
		}
		return null;
	};

	return (id) => {
		if (id === 'selectAll') return entry(id, () => ctx.sel.all(ctx.order));
		return (one && oneEntry(one, id)) ?? itemEntry(id);
	};
}

/** The menu for these items, in your saved order, with only the items that apply. */
export const listMenu = (ctx: ListContext, ids: string[]): MenuEntry[] =>
	buildMenu(ctx.menu ?? DEFAULT_MENUS.dash, listEntries(ctx, ids));

const viewCommands = (ctx: ListContext): PaletteCommand[] => [
	{
		key: 'refresh',
		label: 'Sync with GitHub now',
		icon: RefreshCw,
		command: 'list.refresh',
		keywords: ['refresh', 'update', 'poll'],
		run: ctx.refresh
	},
	{
		key: 'hidden',
		label: ctx.showSnoozed ? 'Back to the list' : 'Show snoozed and muted items',
		icon: ctx.showSnoozed ? AlarmClockOff : AlarmClock,
		command: 'dash.showSnoozed',
		keywords: ['hidden'],
		run: ctx.toggleShowSnoozed
	},
	...(ctx.unreadCount
		? [
				{
					key: 'read-all',
					label: 'Mark all as read',
					icon: CheckCheck,
					keywords: ['unread', 'seen', 'clear'],
					run: ctx.markAllRead
				}
			]
		: []),
	{
		key: 'edit-view',
		label: 'Edit this view',
		icon: Pencil,
		keywords: ['searches', 'sections', 'name', 'settings'],
		run: () => goto(ctx.editPath)
	},
	...groupByOptions(ctx.categoryGroups, ctx.projects, ctx.hasSections)
		.filter((option) => option.id !== ctx.groupBy)
		.map((option) => ({
			key: `group-by-${option.id}`,
			label: `Group by: ${option.label}`,
			icon: Rows3,
			keywords: ['sections'],
			whenSearched: true,
			run: () => ctx.setGroupBy(option.id)
		})),
	...SORT_BY_ORDER.filter((by) => by !== ctx.sort.by).map((by) => ({
		key: `sort-by-${by}`,
		label: `Sort by: ${SORT_BY[by].label}`,
		icon: ArrowUpDown,
		keywords: ['order'],
		whenSearched: true,
		run: () => ctx.setSort(sortWithBy(ctx.sort, by))
	})),
	{
		key: 'sort-reverse',
		label: `Sort: ${dirLabel(reversedSort(ctx.sort))}`,
		icon: ArrowUpDown,
		keywords: ['order', 'reverse'],
		whenSearched: true,
		run: () => ctx.setSort(reversedSort(ctx.sort))
	}
];

export function listCommands(ctx: ListContext, ids: string[]): PaletteGroup[] {
	const one = ids.length === 1 ? ctx.byId(ids[0]) : undefined;
	const items = buildMenu(DEFAULT_MENUS.dash, listEntries(ctx, ids));
	return [
		...(ids.length
			? [{ heading: one?.title ?? `${ids.length} selected`, commands: menuCommands(items) }]
			: []),
		{ heading: 'This view', commands: viewCommands(ctx) }
	];
}

const PAGE_ACTIONS = ['github', 'categories', 'snooze', 'mute', 'read', 'copy'];

export const pageCommands = (ctx: ItemContext, id: string): PaletteCommand[] =>
	menuCommands(buildMenu(PAGE_ACTIONS, itemEntries(ctx, [id])));
