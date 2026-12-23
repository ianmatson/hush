import { describe, expect, it, vi } from 'vitest';
import { SEARCH_VIEW_ID } from './shared/item-views';
import type { DashItem, ItemView } from './shared/types';
import type { ListContext } from './item-commands';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const { listCommands, listMenu } = await import('./item-commands');

const item = (id: string, views: string[]) =>
	({
		id,
		kind: 'pr',
		repo: 'acme/web',
		number: 1,
		title: id,
		url: 'https://github.com/acme/web/pull/1',
		actionUrl: 'https://github.com/acme/web/pull/1',
		ask: 'open',
		dismissed: false,
		muted: false,
		unread: false,
		categories: [],
		views,
		retainedIn: []
	}) as unknown as DashItem;

const items = [item('yours', ['mine', SEARCH_VIEW_ID]), item('found', [SEARCH_VIEW_ID])];

const mine: ItemView = {
	id: 'mine',
	name: 'Mine',
	searches: ['is:open involves:@me'],
	groupBy: 'none',
	hide: ['bots']
};

const context = (over: Partial<ListContext> = {}) =>
	({
		byId: (id: string) => items.find((i) => i.id === id),
		categoryGroups: [],
		groupByChoices: [],
		view: mine,
		unreadCount: 0,
		showSnoozed: false,
		editPath: '/settings/views#view-mine',
		order: items.map((i) => i.id),
		menu: ['copy', 'snooze', 'mute', 'read'],
		sel: { has: () => false },
		...over
	}) as unknown as ListContext;

const keysOf = (ids: string[]) => listMenu(context(), ids).map(({ key }) => key);

describe('listMenu', () => {
	it('offers snooze, mute, and read only when each item is in your views', () => {
		expect(keysOf(['yours'])).toEqual(['copy', 'snooze', 'mute', 'read']);
		expect(keysOf(['found'])).toEqual(['copy']);
		expect(keysOf(['yours', 'found'])).toEqual(['copy']);
	});
});

describe('listCommands', () => {
	const lastGroup = (editPath: string | null) => listCommands(context({ editPath }), []).at(-1)!;

	it('edits a saved view, and has nothing to edit for a search', () => {
		const saved = lastGroup('/settings/views#view-mine');
		expect(saved.heading).toBe('This view');
		expect(saved.commands.some(({ key }) => key === 'edit-view')).toBe(true);
		const search = lastGroup(null);
		expect(search.heading).toBe('This search');
		expect(search.commands.some(({ key }) => key === 'edit-view')).toBe(false);
	});

	it('shows and hides what a saved view can hide', () => {
		const change = vi.fn();
		const { commands } = listCommands(context({ change }), []).at(-1)!;
		const named = (label: string) => commands.find((command) => command.label === label);
		named('Show what bots open')?.run();
		expect(change).toHaveBeenLastCalledWith({ hide: [] });
		named('Hide drafts of others')?.run();
		expect(change).toHaveBeenLastCalledWith({ hide: ['bots', 'drafts'] });
		expect(named('Hide merged and closed')).toBeDefined();
	});
});
