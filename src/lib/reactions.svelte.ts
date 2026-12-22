import { toast } from 'svelte-sonner';
import { api } from '$lib/api';
import { queryClient } from '$lib/queries';
import { toggled } from '$lib/shared/reactions';
import type { ReactionContent, Reactions } from '$lib/shared/types';

export class ReactionState {
	readonly #saved: () => Reactions | undefined;
	groups = $derived.by(() => this.#saved()?.groups ?? []);
	justAdded = $state<ReactionContent | null>(null);
	#busy = false;

	constructor(saved: () => Reactions | undefined) {
		this.#saved = saved;
	}

	get canReact() {
		return !!this.#saved()?.canReact;
	}

	isMine(content: ReactionContent) {
		return this.groups.some((g) => g.content === content && g.mine);
	}

	toggle = async (content: ReactionContent) => {
		const saved = this.#saved();
		if (this.#busy || !saved?.canReact) return;
		const before = this.groups;
		const adding = !this.isMine(content);
		this.groups = toggled({ ...saved, groups: before }, content);
		this.justAdded = adding ? content : null;
		this.#busy = true;
		try {
			await api.react(saved.id, content, adding);
			queryClient.invalidateQueries({ queryKey: ['peek'], refetchType: 'none' });
		} catch (err) {
			this.groups = before;
			toast.error(`Reaction: ${(err as Error).message}`);
		} finally {
			this.#busy = false;
		}
	};
}
