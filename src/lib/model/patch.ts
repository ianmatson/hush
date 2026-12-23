import type { ItemsResponse, ViewRow } from './present';
import type { ItemId } from './types';

export const MAX_PATCH_ROWS = 25;

export interface ItemsPatch extends Partial<Pick<ItemsResponse, 'views' | 'projects' | 'teams'>> {
	from: number;
	revision: number;
	evaluatedAt: number;
	rows: ViewRow[];
	gone: ItemId[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function itemsPatch(before: ItemsResponse, after: ItemsResponse): ItemsPatch | null {
	const known = new Map(before.rows.map((row) => [row.itemId, row]));
	const rows = after.rows.filter((row) => !same(row, known.get(row.itemId)));
	if (rows.length > MAX_PATCH_ROWS) return null;
	const kept = new Set(after.rows.map((row) => row.itemId));
	return {
		from: before.revision,
		revision: after.revision,
		evaluatedAt: after.evaluatedAt,
		rows,
		gone: [...known.keys()].filter((id) => !kept.has(id)),
		...(!same(before.views, after.views) && { views: after.views }),
		...(!same(before.projects, after.projects) && { projects: after.projects }),
		...(!same(before.teams, after.teams) && { teams: after.teams })
	};
}

export const changesNothing = ({
	from,
	revision,
	evaluatedAt: _,
	rows,
	gone,
	...rest
}: ItemsPatch) => from === revision && !rows.length && !gone.length && !Object.keys(rest).length;

export const patchFits = (shown: ItemsResponse, patch: ItemsPatch) =>
	shown.revision === patch.from || shown.revision === patch.revision;

export function patchedItems(shown: ItemsResponse, patch: ItemsPatch): ItemsResponse {
	const changed = new Map(patch.rows.map((row) => [row.itemId, row]));
	const removed = new Set(patch.gone);
	const updated = shown.rows
		.filter((row) => !removed.has(row.itemId))
		.map((row) => {
			const next = changed.get(row.itemId);
			changed.delete(row.itemId);
			return next ?? row;
		});
	return {
		revision: patch.revision,
		evaluatedAt: patch.evaluatedAt,
		rows: [...updated, ...changed.values()],
		views: patch.views ?? shown.views,
		projects: patch.projects ?? shown.projects,
		teams: patch.teams ?? shown.teams
	};
}
