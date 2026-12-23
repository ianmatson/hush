import { MINUTE_MS } from '../../src/lib/shared/durations';
import { unsavedView } from '../../src/lib/shared/item-views';
import { counted } from '../../src/lib/shared/text';
import { compileViews, type Compiled } from '../../src/lib/model/compile';
import { createEvaluator } from '../../src/lib/model/evaluate';
import { presentItems, type ItemsResponse } from '../../src/lib/model/present';
import { applySourceRead, newSource, type SourceRead } from '../../src/lib/model/sources';
import type { Item, ItemId, Source } from '../../src/lib/model/types';
import { evaluationOf, newItem, seenAsNow, type WorkspaceData } from './commit';
import type { ItemsResult } from './engine';

export const MAX_SEARCH_READS = 200;

export const tryAgainAfter = (retryAt: number, now: number) =>
	`GitHub asked Hush to wait. Try again in ${counted(
		Math.max(1, Math.ceil((retryAt - now) / MINUTE_MS)),
		'minute'
	)}.`;

export function compileSearch(search: string, data: WorkspaceData, now: number): Compiled {
	const context = evaluationOf(data.config, data.items, data.sources, now);
	const dash = { ...context.dash, hideBots: false, hideOthersDrafts: false };
	return compileViews([unsavedView(search)], { ...context, dash });
}

const candidatesOf = (read: SourceRead) => (read.outcome === 'ok' ? read.window.candidates : []);

export function itemsToFetch(
	reads: ReadonlyMap<string, SourceRead>,
	{ items }: WorkspaceData,
	keptFresh: ReadonlySet<ItemId>
): ItemId[] {
	const unknown = [...reads.values()]
		.flatMap(candidatesOf)
		.filter(({ id }) => !(items.has(id) && keptFresh.has(id)))
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
	return [...new Set(unknown.map(({ id }) => id))].slice(0, MAX_SEARCH_READS);
}

const idsInViews = ({ views }: WorkspaceData) =>
	new Set([...views.values()].flatMap(({ members, retained }) => [...members, ...retained]));

function itemsFound(
	found: ItemsResult,
	data: WorkspaceData,
	keptFresh: ReadonlySet<ItemId>,
	now: number
): Map<ItemId, Item> {
	const { me, projectAccess } = data.config;
	const inViews = idsInViews(data);
	const known = [...data.items.values()].filter(({ id }) => keptFresh.has(id));
	const read = found.read.map((facts) => newItem(facts, projectAccess));
	return new Map(
		[...read, ...known].map((item) => [
			item.id,
			inViews.has(item.id) ? item : seenAsNow(item, me, now)
		])
	);
}

export function searchAnswer(
	asked: Compiled,
	reads: ReadonlyMap<string, SourceRead>,
	found: ItemsResult,
	data: WorkspaceData,
	keptFresh: ReadonlySet<ItemId>,
	now: number
): ItemsResponse {
	const { config, revision } = data;
	const items = itemsFound(found, data, keptFresh, now);
	const inaccessible = new Set(found.inaccessible);
	const readInFull = (read: SourceRead) =>
		candidatesOf(read).every(({ id }) => items.has(id) || inaccessible.has(id));
	const sources = new Map<string, Source>(
		asked.sources.map((spec) => {
			const read = reads.get(spec.id);
			if (!read) return [spec.id, newSource(spec)];
			const source = applySourceRead(newSource(spec), read, now);
			const window = source.window && {
				...source.window,
				truncated: source.window.truncated || !readInFull(read)
			};
			return [spec.id, { ...source, window }];
		})
	);
	return presentItems({
		revision,
		now,
		views: asked.views,
		states: new Map(),
		evaluator: createEvaluator(evaluationOf(config, items, sources, now)),
		projects: config.projects,
		teams: config.teams
	});
}
