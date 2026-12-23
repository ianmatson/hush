import type { DashItem } from '$lib/shared/types';

interface InView {
	id: string;
	url: string;
}

export function listTarget(
	peek: InView | null,
	cursor: DashItem | undefined,
	selected: DashItem[],
	itemOf: (id: string) => DashItem | undefined
) {
	const inView = peek ?? cursor;
	const itemInView = inView && itemOf(inView.id);
	const items = selected.length || !itemInView ? selected : [itemInView];
	return {
		inView,
		itemInView,
		items,
		urls: items.length || !inView ? items.map((i) => i.url) : [inView.url]
	};
}
