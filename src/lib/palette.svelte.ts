import { untrack } from 'svelte';
import type { MenuAction } from '$lib/menu';
import { groupedBy } from '$lib/shared/grouped-by';
import type { DashKind } from '$lib/shared/types';
import type { Tone } from '$lib/tones';

export interface PaletteCommand extends MenuAction {
	keywords?: string[];
	tone?: Tone;
	url?: string;
	whenSearched?: boolean;
}

export interface PaletteGroup {
	heading: string;
	commands: PaletteCommand[];
}

/** Where a palette item lives, so the page can open it in the peek after navigation. */
type PeekRequest = { id: string; view: string; kind: DashKind };

const RECENT_KEY = 'hush:palette-recent';
const RECENT_MAX = 4;

class Palette {
	open = $state(false);
	/** Set by the palette; the page that shows the item opens it in the peek and clears this. */
	peekRequest = $state<PeekRequest | null>(null);
	/** Actions from the current page (on the cursor row or the selection). */
	#sources = $state.raw<(() => PaletteGroup[])[]>([]);
	recent = $state<string[]>([]);

	constructor() {
		if (typeof localStorage !== 'undefined')
			try {
				this.recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
			} catch {
				this.recent = [];
			}
	}

	/** Call in an $effect: `$effect(() => palette.register(() => [...]))`. Returns the cleanup. */
	register(source: () => PaletteGroup[]) {
		// Untracked: the caller's $effect must not depend on the list it changes.
		untrack(() => (this.#sources = [...this.#sources, source]));
		return () => untrack(() => (this.#sources = this.#sources.filter((s) => s !== source)));
	}

	/** Read inside a reactive context: sources read page state when called. */
	get pageGroups(): PaletteGroup[] {
		const byHeading = groupedBy(
			this.#sources.flatMap((source) => source()),
			(group) => group.heading
		);
		return [...byHeading].map(([heading, same]) => ({
			heading,
			commands: same.flatMap((group) => group.commands)
		}));
	}

	remember(id: string) {
		this.recent = [id, ...this.recent.filter((r) => r !== id)].slice(0, RECENT_MAX);
		localStorage.setItem(RECENT_KEY, JSON.stringify(this.recent));
	}
}

export const palette = new Palette();
