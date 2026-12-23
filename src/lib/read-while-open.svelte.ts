import { untrack } from 'svelte';
import { markItemsSeen, setItemsRead } from '$lib/item-actions';
import { pageIsInFrontOfYou } from '$lib/page-focus';
import type { DashItem } from '$lib/shared/types';

export function readWhileOpen(openItem: () => DashItem | null | undefined, afterMs = 0) {
	const id = $derived(openItem()?.id);
	const revision = $derived(openItem()?.revision);
	let keptUnread: string | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		void revision;
		if (keptUnread !== id) keptUnread = null;
		if (!id || keptUnread || !pageIsInFrontOfYou()) return;
		timer = setTimeout(() => markItemsSeen([id]), afterMs);
		return () => clearTimeout(timer);
	});

	return function setRead(ids: string[], read: boolean) {
		const here = untrack(() => id);
		if (here && ids.includes(here)) {
			clearTimeout(timer);
			keptUnread = read ? null : here;
		}
		return setItemsRead(ids, read);
	};
}
