import type { QueryKey } from '@tanstack/svelte-query';
import { changedSince } from '$lib/model/sources';
import { keys, queryClient } from '$lib/queries';
import type { DashItem, PeekDTO, PeekEntry } from '$lib/shared/types';

export function updatePeek(repo: string, number: number, change: (old: PeekDTO) => PeekDTO) {
	queryClient.setQueryData<PeekDTO>(keys.peek(repo, number), (old) => old && change(old));
}

export function updateEntry(repo: string, number: number, id: string, changed: Partial<PeekEntry>) {
	updatePeek(repo, number, (old) => ({
		...old,
		timeline: {
			...old.timeline,
			items: old.timeline.items.map((entry) => (entry.id === id ? { ...entry, ...changed } : entry))
		}
	}));
}

export const reloadPeek = (repo: string, number: number) =>
	queryClient.invalidateQueries({ queryKey: keys.peek(repo, number) });

export function refreshItemDetails(repo: string, number: number) {
	const queryKeys: QueryKey[] = [
		keys.peek(repo, number),
		keys.reviewThreads(repo, number),
		keys.pullViewed(repo, number)
	];
	const unlessOnItsWay = { cancelRefetch: false };
	return Promise.all(
		queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }, unlessOnItsWay))
	);
}

const isOutdated = ({ fingerprint }: PeekDTO, row: DashItem) =>
	changedSince(fingerprint, { ...row, reviewDecision: fingerprint.reviewDecision });

export function refreshOutdatedPeeks(rows: DashItem[]) {
	const listed = new Map(rows.map((row) => [row.itemId, row]));
	for (const [, peek] of queryClient.getQueriesData<PeekDTO>({ queryKey: keys.peeks })) {
		const row = peek && listed.get(peek.fingerprint.id);
		if (row && isOutdated(peek, row)) void refreshItemDetails(peek.repo, peek.number);
	}
}
