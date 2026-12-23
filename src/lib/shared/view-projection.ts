import { matchesCategoryFilters, type CategoryFilter } from './categories';
import { closedSectionLabel } from './closed-items';
import { groupWithClosed, type GroupContext } from './grouping';
import { hides } from './hideable';
import { SEARCH_VIEW_ID } from './item-views';
import { sortItemsBy, sortOfView } from './sorting';
import type { CategoryGroup, DashItem, DashKind, ItemView } from './types';

export const inYourViews = ({ views, retainedIn }: Pick<DashItem, 'views' | 'retainedIn'>) =>
	[...views, ...retainedIn].some((id) => id !== SEARCH_VIEW_ID);

export function withYourRows(found: DashItem[], yours: DashItem[]): DashItem[] {
	const yoursById = new Map(yours.map((row) => [row.itemId, row]));
	return found.map((row) => {
		const own = yoursById.get(row.itemId);
		return own ? { ...own, views: [...own.views, SEARCH_VIEW_ID] } : row;
	});
}

export function withFoundRows(yours: DashItem[], found: DashItem[], view: string): DashItem[] {
	const inView = withYourRows(found, yours).map((row) => ({
		...row,
		views: row.views.map((id) => (id === SEARCH_VIEW_ID ? view : id))
	}));
	const shown = new Set(inView.map(({ itemId }) => itemId));
	return [...inView, ...yours.filter(({ itemId }) => !shown.has(itemId))];
}

export const inSavedView = (item: DashItem, view: ItemView) =>
	item.views.includes(view.id) || (!hides(view, 'closed') && item.retainedIn.includes(view.id));

export const inViewPopulation = (item: DashItem, view: ItemView, showSnoozed = false) =>
	item.dismissed === showSnoozed && inSavedView(item, view);

export const asSeenIn = (item: DashItem, view: ItemView): DashItem => ({
	...item,
	retained: !item.views.includes(view.id)
});

export function viewPopulation(
	items: DashItem[],
	view: ItemView,
	categoryGroups: CategoryGroup[],
	categoryFilter: CategoryFilter[] = [],
	showSnoozed = false
): DashItem[] {
	return items
		.filter(
			(item) =>
				inViewPopulation(item, view, showSnoozed) &&
				matchesCategoryFilters(item.categories, categoryFilter, categoryGroups)
		)
		.map((item) => asSeenIn(item, view));
}

export function savedViewSections(
	items: DashItem[],
	view: ItemView,
	context: GroupContext,
	kinds: DashKind[]
) {
	return groupWithClosed(
		sortItemsBy(items, sortOfView(view)),
		view.groupBy,
		{ ...context, sections: view.sections },
		closedSectionLabel(kinds)
	);
}
