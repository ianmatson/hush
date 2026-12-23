import { viewChoices } from '../../src/lib/shared/item-views';
import { readsBoard } from '../../src/lib/shared/projects';
import type { DashSettings, Hideable, ItemView } from '../../src/lib/shared/types';
import type { Config } from './commit';

type OldDash = DashSettings & { hideBots?: boolean; hideOthersDrafts?: boolean };
type OldView = ItemView & { keepClosed?: boolean };

const onlyReadsBoards = (view: ItemView) => viewChoices(view).every(({ text }) => readsBoard(text));

export function withHidePerView(config: Config): Config {
	const { hideBots, hideOthersDrafts, ...dash } = config.settings.dash as OldDash;
	if (hideBots === undefined) return config;
	const views = config.settings.views.map((old: OldView): ItemView => {
		const { keepClosed, ...view } = old;
		const filtered = !onlyReadsBoards(view);
		const hidden: Record<Hideable, boolean> = {
			closed: keepClosed === false,
			bots: filtered && hideBots,
			drafts: filtered && !!hideOthersDrafts
		};
		const hide = (Object.keys(hidden) as Hideable[]).filter((kind) => hidden[kind]);
		return hide.length ? { ...view, hide } : view;
	});
	return { ...config, settings: { ...config.settings, dash, views } };
}
