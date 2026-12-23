import { api } from '$lib/api';
import { reloadPeek } from '$lib/peek-cache';
import { pendingChanges } from '$lib/pending-changes';
import { keys, queryClient } from '$lib/queries';
import {
	withComment,
	withoutComment,
	type ReviewThread,
	type ThreadComment
} from '$lib/shared/diff';
import type { ItemRef } from '$lib/shared/item-page';

const NO_THREADS: ReviewThread[] = [];

export function refreshThreads({ repo, number }: ItemRef) {
	void reloadPeek(repo, number);
	return queryClient.refetchQueries({ queryKey: keys.reviewThreads(repo, number) });
}

const changes = pendingChanges<ReviewThread[]>(refreshThreads);

export const shownThreads = (item: ItemRef, read: ReviewThread[] = NO_THREADS) =>
	changes.over(item, read);

const inThread =
	(id: string, change: (thread: ReviewThread) => ReviewThread) => (threads: ReviewThread[]) =>
		threads
			.map((thread) => (thread.id === id ? change(thread) : thread))
			.filter((thread) => thread.comments.length > 0);

const showComment =
	(id: string) =>
	({ comment }: { comment: ThreadComment | null }) =>
		inThread(id, (thread) => (comment ? withComment(thread, comment) : thread));

export const resolveThread = (item: ItemRef, id: string, resolved: boolean) =>
	changes.showFirst(
		item,
		inThread(id, (thread) => ({
			...thread,
			resolved,
			canResolve: !resolved,
			canUnresolve: resolved
		})),
		() => api.setThreadResolved(item, id, resolved)
	);

export const replyToThread = (item: ItemRef, id: string, body: string) =>
	changes.showAnswer(item, showComment(id), () => api.replyToThread(item, id, body));

export const editThreadComment = (item: ItemRef, id: string, commentId: string, body: string) =>
	changes.showAnswer(item, showComment(id), () => api.editReviewComment(item, commentId, body));

export const deleteThreadComment = (item: ItemRef, id: string, commentId: string) =>
	changes.showFirst(
		item,
		inThread(id, (thread) => withoutComment(thread, commentId)),
		() => api.deleteReviewComment(item, commentId)
	);
