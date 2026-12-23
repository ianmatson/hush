import { api } from '$lib/api';
import { pendingChanges } from '$lib/pending-changes';
import { keys, queryClient } from '$lib/queries';
import type { ViewedFiles } from '$lib/shared/diff';
import type { ItemRef } from '$lib/shared/item-page';

const NONE_VIEWED: ViewedFiles = {};

const marks = pendingChanges<ViewedFiles>(({ repo, number }) =>
	queryClient.refetchQueries({ queryKey: keys.pullViewed(repo, number) })
);

export const shownViewedFiles = (item: ItemRef, read: ViewedFiles = NONE_VIEWED) =>
	marks.over(item, read);

export const setFileViewed = (
	item: ItemRef,
	pullRequestId: string,
	path: string,
	viewed: boolean
) =>
	marks.showFirst(
		item,
		(files) => ({ ...files, [path]: viewed ? 'VIEWED' : undefined }),
		() => api.setFileViewed(pullRequestId, path, viewed)
	);
