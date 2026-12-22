import { keys, queryClient } from '$lib/queries';
import type { PeekDTO, PeekEntry } from '$lib/shared/types';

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
