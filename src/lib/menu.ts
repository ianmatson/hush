import type { Component } from 'svelte';
import type { MarkColor } from '$lib/shared/types';
import { SEP, tidySeparators } from '$lib/shared/menus';

export interface MenuAction {
	key: string;
	label: string;
	icon?: Component;
	mark?: { color: MarkColor; icon?: string };
	detail?: string;
	command?: string;
	checked?: boolean;
	run: () => void;
}

/** One entry of a built menu (see AppMenu). Pages build these from Settings → Shortcuts. */
export type MenuEntry =
	| ({ type: 'item'; note?: string; disabled?: boolean } & MenuAction)
	| { type: 'sep'; key: string }
	| {
			type: 'sub';
			key: string;
			label: string;
			icon?: Component;
			items: MenuEntry[];
			sentence?: boolean;
	  };

export const joinGroups = (groups: MenuEntry[][]): MenuEntry[] =>
	groups
		.filter((group) => group.length)
		.flatMap((group, k): MenuEntry[] =>
			k ? [{ type: 'sep', key: `sep-${group[0].key}` }, ...group] : group
		);

/**
 * Build a menu from saved ids. `make` returns the entry for an id, or null when it does not apply
 * here (then it is left out). Separators are tidied after that.
 */
export function buildMenu(
	ids: string[],
	make: (id: string) => MenuEntry | MenuEntry[] | null
): MenuEntry[] {
	const entries = ids.flatMap((id, k) =>
		id === SEP ? ({ type: 'sep', key: `sep-${k}` } as MenuEntry) : make(id)
	);
	return tidySeparators(
		entries.filter((e): e is MenuEntry => !!e),
		(e) => e.type === 'sep'
	);
}
