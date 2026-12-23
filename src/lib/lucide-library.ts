import type { Component } from 'svelte';

const ICON_DIR = '/node_modules/@lucide/svelte/dist/icons/';
const LOADERS = import.meta.glob<Component>('/node_modules/@lucide/svelte/dist/icons/*.svelte', {
	import: 'default'
});

export const ALL_LUCIDE_IDS = Object.keys(LOADERS)
	.map((path) => path.slice(ICON_DIR.length, -'.svelte'.length))
	.sort();

const loaded = new Map<string, Promise<Component | null>>();

export function loadLucide(id: string): Promise<Component | null> {
	let icon = loaded.get(id);
	if (!icon) {
		const load = LOADERS[`${ICON_DIR}${id}.svelte`];
		icon = load ? load().catch(() => null) : Promise.resolve(null);
		loaded.set(id, icon);
	}
	return icon;
}
