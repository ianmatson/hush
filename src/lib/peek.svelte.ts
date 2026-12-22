import type { Snippet } from 'svelte';
import type { DashItem } from '$lib/shared/types';

export interface PeekTarget {
	id: string;
	repo: string;
	number: number;
	title: string;
	url: string;
	item?: DashItem;
}

export interface PlaceInList {
	position: number;
	size: number;
}

export interface PeekPage {
	header: Snippet<[PeekTarget]>;
	footer: Snippet<[DashItem]>;
	readonly place: PlaceInList | null;
	move: (step: 1 | -1) => void;
}

/**
 * The peek is one panel for the list pages, so it stays open when you change between them. The
 * page that opened it "owns" it (for example "view:mine:pr"): only the owner moves it with its
 * cursor and adds its actions (Snooze, Copy link…). Another page takes it over when you peek
 * something there (a click, Space, J/K while it is open).
 */
class Peek {
	owner = $state<string | null>(null);
	target = $state.raw<PeekTarget | null>(null);
	page = $state.raw<PeekPage | null>(null);
	heldId = $state<string | null>(null);

	claim(owner: string) {
		if (this.owner !== owner) this.heldId = null;
		this.owner = owner;
	}

	close() {
		this.owner = null;
		this.target = null;
		this.page = null;
		this.heldId = null;
	}

	hold(repo: string, number: number) {
		const target = this.target;
		if (target?.repo === repo && target.number === number) this.heldId = target.id;
	}

	release() {
		this.heldId = null;
	}

	releaseUnlessOn(id: string | null) {
		if (this.heldId !== id) this.heldId = null;
	}
}

export const peek = new Peek();
