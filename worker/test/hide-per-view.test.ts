import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/lib/shared/settings';
import type { ItemView } from '../../src/lib/shared/types';
import { withHidePerView } from '../workspace/hide-per-view';
import { WorkspaceStore } from '../workspace/store';
import { configWith, memoryStorage, settingsWith } from './workspace-fixtures';

type OldView = ItemView & { keepClosed?: boolean };

const view = (id: string, over: Partial<OldView> = {}): OldView => ({
	id,
	name: id,
	searches: ['is:pr is:open repo:acme/web'],
	groupBy: 'none',
	...over
});

function oldConfig(views: OldView[], hidden: { hideBots: boolean; hideOthersDrafts: boolean }) {
	const settings = settingsWith(views);
	return configWith({ ...settings, dash: { ...settings.dash, ...hidden } });
}

describe('withHidePerView', () => {
	it('gives each view what the old settings hid', () => {
		const board = { searches: ['project:acme/7 status:"In review"'] };
		const old = oldConfig(
			[view('plain'), view('no-closed', { keepClosed: false }), view('board', board)],
			{ hideBots: true, hideOthersDrafts: false }
		);
		const { settings } = withHidePerView(old);
		expect(settings.views).toEqual([
			view('plain', { hide: ['bots'] }),
			view('no-closed', { hide: ['closed', 'bots'] }),
			view('board', board)
		]);
		expect(settings.dash).toEqual(DEFAULT_SETTINGS.dash);
	});

	it('turns the old defaults into the new ones', () => {
		const [{ hide: _, ...mine }] = DEFAULT_SETTINGS.views;
		const old = oldConfig([mine], { hideBots: true, hideOthersDrafts: true });
		expect(withHidePerView(old).settings.views).toEqual(DEFAULT_SETTINGS.views);
	});

	it('happens once, when the workspace opens', () => {
		const store = new WorkspaceStore(memoryStorage());
		store.migrate();
		store.create(oldConfig([view('plain')], { hideBots: true, hideOthersDrafts: true }));
		store.migrate();
		const converted = store.load()!.config;
		expect(converted.settings.views).toEqual([view('plain', { hide: ['bots', 'drafts'] })]);
		expect(withHidePerView(converted)).toBe(converted);
	});
});
