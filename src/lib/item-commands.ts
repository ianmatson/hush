import { goto } from '$app/navigation';
import { willMute, willRead, willWake, type ItemActions } from '$lib/item-toggles';
import { buildMenu, type MenuAction, type MenuEntry } from '$lib/menu';
import { MENU_ICONS } from '$lib/menu-icons';
import { menuCommands } from '$lib/palette-groups';
import type { PaletteCommand, PaletteGroup } from '$lib/palette.svelte';
import type { Selection } from '$lib/selection.svelte';
import type { CategoryPin } from '$lib/shared/categories';
import { ASK_LABEL } from '$lib/shared/dashboard';
import type { GroupByOption } from '$lib/shared/grouping';
import { hideChoices } from '$lib/shared/hideable';
import { itemPagePath } from '$lib/shared/item-page';
import { DEFAULT_MENUS, MENU_ITEMS } from '$lib/shared/menus';
import {
	SORT_BY,
	SORT_BY_ORDER,
	dirLabel,
	reversedSort,
	sortOfView,
	sortWithBy
} from '$lib/shared/sorting';
import { lowerFirstWord } from '$lib/shared/text';
import type { CategoryGroup, DashItem, Hideable, ItemView } from '$lib/shared/types';
import { inYourViews } from '$lib/shared/view-projection';
import { snoozeMenu } from '$lib/snooze-menu';
import AlarmClock from '@lucide/svelte/icons/alarm-clock';
import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
import CheckCheck from '@lucide/svelte/icons/check-check';
import Eye from '@lucide/svelte/icons/eye';
import EyeOff from '@lucide/svelte/icons/eye-off';
import Mail from '@lucide/svelte/icons/mail';
import Pencil from '@lucide/svelte/icons/pencil';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Rows3 from '@lucide/svelte/icons/rows-3';
import Sparkles from '@lucide/svelte/icons/sparkles';

export interface ItemContext extends ItemActions {
	byId(id: string): DashItem | undefined;
	openGitHub(id: string): unknown;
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
	readonly view: ItemView;
	readonly editPath: string | null;
	change(patch: Partial<ItemView>): void;
	readonly groupByChoices: GroupByOption[];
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
				return willWake(items)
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
				const unread = willRead(items);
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
		return items.length && items.every(inYourViews) ? trackedEntry(id) : null;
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
					: entry(id, () => ctx.open(i, i.actionUrl), { label: ASK_LABEL[i.ask] });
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

const editCommand = (path: string): PaletteCommand => ({
	key: 'edit-view',
	label: 'Edit this view',
	icon: Pencil,
	keywords: ['searches', 'sections', 'name', 'settings'],
	run: () => goto(path)
});

const HIDE_KEYWORDS: Record<Hideable, string[]> = {
	closed: ['done', 'recent'],
	bots: ['dependabot', 'renovate', 'apps'],
	drafts: ['pull requests']
};

const hideCommands = ({ view, change }: ListContext): PaletteCommand[] =>
	hideChoices(view).map(({ kind, label, hidden, toggled }) => ({
		key: `hide-${kind}`,
		label: `${hidden ? 'Show' : 'Hide'} ${lowerFirstWord(label)}`,
		icon: hidden ? Eye : EyeOff,
		keywords: HIDE_KEYWORDS[kind],
		whenSearched: true,
		run: () => change({ hide: toggled })
	}));

const sortCommands = ({ view, change }: ListContext): PaletteCommand[] => {
	const sort = sortOfView(view);
	return [
		...SORT_BY_ORDER.filter((by) => by !== sort.by).map((by) => ({
			key: `sort-by-${by}`,
			label: `Sort by: ${SORT_BY[by].label}`,
			icon: ArrowUpDown,
			keywords: ['order'],
			whenSearched: true,
			run: () => change({ sort: sortWithBy(sort, by) })
		})),
		{
			key: 'sort-reverse',
			label: `Sort: ${dirLabel(reversedSort(sort))}`,
			icon: ArrowUpDown,
			keywords: ['order', 'reverse'],
			whenSearched: true,
			run: () => change({ sort: reversedSort(sort) })
		}
	];
};

const viewCommands = (ctx: ListContext): PaletteCommand[] => [
	{
		key: 'refresh',
		label: 'Refresh from GitHub',
		icon: RefreshCw,
		command: 'list.refresh',
		keywords: ['sync', 'update', 'poll'],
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
	...(ctx.editPath ? [editCommand(ctx.editPath), ...hideCommands(ctx)] : []),
	...ctx.groupByChoices
		.filter((option) => option.id !== ctx.view.groupBy)
		.map((option) => ({
			key: `group-by-${option.id}`,
			label: `Group by: ${option.label}`,
			icon: Rows3,
			keywords: ['sections'],
			whenSearched: true,
			run: () => ctx.change({ groupBy: option.id })
		})),
	...sortCommands(ctx)
];

export function listCommands(ctx: ListContext, ids: string[]): PaletteGroup[] {
	const one = ids.length === 1 ? ctx.byId(ids[0]) : undefined;
	const items = buildMenu(DEFAULT_MENUS.dash, listEntries(ctx, ids));
	return [
		...(ids.length
			? [{ heading: one?.title ?? `${ids.length} selected`, commands: menuCommands(items) }]
			: []),
		{ heading: ctx.editPath ? 'This view' : 'This search', commands: viewCommands(ctx) }
	];
}

const PAGE_ACTIONS = ['github', 'categories', 'snooze', 'mute', 'read', 'copy'];

export const pageCommands = (ctx: ItemContext, id: string): PaletteCommand[] =>
	menuCommands(buildMenu(PAGE_ACTIONS, itemEntries(ctx, [id])));
