import { describe, expect, it } from 'vitest';
import type { MenuEntry } from './menu';
import { browseGroups, menuCommands, searchGroups } from './palette-groups';
import type { PaletteCommand, PaletteGroup } from './palette.svelte';

const nothing = () => {};

const command = (label: string, more: Partial<PaletteCommand> = {}): PaletteCommand => ({
	key: label,
	label,
	run: nothing,
	...more
});

const group = (heading: string, ...commands: PaletteCommand[]): PaletteGroup => ({
	heading,
	commands
});

const labels = (groups: PaletteGroup[]) =>
	groups.map((g) => [g.heading, ...g.commands.map((c) => c.label)]);

describe('menuCommands', () => {
	const menu: MenuEntry[] = [
		{ type: 'item', key: 'mute', label: 'Mute', run: nothing },
		{ type: 'sep', key: 'sep' },
		{ type: 'item', key: 'approve', label: 'Approve', blocked: 'It is closed.', run: nothing },
		{
			type: 'sub',
			key: 'snooze',
			label: 'Snooze',
			sentence: true,
			items: [
				{ type: 'item', key: 'tomorrow', label: 'Until tomorrow', command: 's', run: nothing },
				{ type: 'item', key: 'monday', label: 'Until next week', run: nothing }
			]
		},
		{
			type: 'sub',
			key: 'effort',
			label: 'Effort',
			items: [{ type: 'item', key: 'low', label: 'Low', run: nothing }]
		}
	];

	it('names a choice of a submenu after its menu', () => {
		expect(menuCommands(menu).map((c) => c.label)).toEqual([
			'Mute',
			'Snooze until tomorrow',
			'Snooze until next week',
			'Effort: Low'
		]);
	});

	it('shows the choices of a submenu that have no key only in a search', () => {
		expect(browseGroups([group('Item', ...menuCommands(menu))])).toMatchObject([
			{ commands: [{ label: 'Mute' }, { label: 'Snooze until tomorrow' }] }
		]);
	});
});

describe('searchGroups', () => {
	it('needs every word, in the label or the keywords', () => {
		const views = group('Views', command('Website', { keywords: ['repo:acme/site'] }));
		expect(labels(searchGroups([views], 'web acme'))).toEqual([['Views', 'Website']]);
		expect(searchGroups([views], 'web other')).toEqual([]);
	});

	it('puts the start of the label before the start of a word, and that before the middle', () => {
		const items = group('Items', command('Commerge'), command('Then merge'), command('Merge it'));
		expect(labels(searchGroups([items], 'merge'))).toEqual([
			['Items', 'Merge it', 'Then merge', 'Commerge']
		]);
	});

	it('puts the group with the best match first', () => {
		const found = searchGroups(
			[group('Items', command('Fix the settings page')), group('Settings', command('Settings'))],
			'settings'
		);
		expect(found.map((g) => g.heading)).toEqual(['Settings', 'Items']);
	});

	it('finds an item by its number', () => {
		const items = group('Items', command('Fix it', { keywords: ['acme/site', '#123'] }));
		expect(labels(searchGroups([items], '123'))).toEqual([['Items', 'Fix it']]);
	});
});

describe('browseGroups', () => {
	it('leaves out what only a search shows, and the groups that are then empty', () => {
		const shown = browseGroups([
			group('Items', command('Fix it', { whenSearched: true })),
			group('Hush', command('Sign out'), command('Theme: Nord', { whenSearched: true }))
		]);
		expect(labels(shown)).toEqual([['Hush', 'Sign out']]);
	});
});
