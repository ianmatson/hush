<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { reloadPeek, updateEntry } from '$lib/peek-cache';
	import { withProgress } from '$lib/progress-toast';
	import { keys, queryClient, refetchUnlessLive, reviewThreadsQuery } from '$lib/queries';
	import { verdictOf } from '$lib/review-state';
	import { reviewThreadPath } from '$lib/shared/in-app-links';
	import { FILES_TAB, itemPagePath } from '$lib/shared/item-page';
	import type { PeekEntry } from '$lib/shared/types';
	import { taskCheckboxes, type SavedTaskText } from '$lib/task-checkboxes';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import Comment from './comment.svelte';
	import ReviewThread from './review-thread.svelte';

	let { entry, repo, number }: { entry: PeekEntry; repo: string; number: number } = $props();

	const isReview = $derived(entry.type === 'review');
	const canEdit = $derived(
		!!entry.canEdit && typeof entry.body === 'string' && (!isReview || !!entry.body.trim())
	);
	const threadsQ = createQuery(() => ({
		...reviewThreadsQuery(repo, number),
		enabled: isReview && !!entry.inline
	}));
	const threads = $derived(
		(threadsQ.data?.threads ?? []).filter((thread) => thread.reviewId === entry.id)
	);

	function show(saved: Partial<PeekEntry>) {
		updateEntry(repo, number, entry.id, saved);
		refetchUnlessLive(keys.items);
	}

	const save = (text: string) =>
		withProgress('Saving comment…', 'Comment saved', async () => {
			const saved = await api.editComment(entry.id, text);
			await queryClient.cancelQueries({ queryKey: keys.peek(repo, number) });
			show(saved);
		});

	function refreshThreads() {
		void reloadPeek(repo, number);
		return queryClient.refetchQueries({ queryKey: keys.reviewThreads(repo, number) });
	}
</script>

<Comment
	id={entry.id}
	author={entry.author}
	at={entry.at}
	url={entry.url}
	html={entry.html}
	body={entry.body}
	reactions={entry.html.trim() || entry.reactions?.groups.length ? entry.reactions : undefined}
	verdict={isReview ? verdictOf(entry.state) : undefined}
	tasks={entry.canUpdate
		? taskCheckboxes({
				id: entry.id,
				markdown: entry.body ?? '',
				onsaved: (saved: SavedTaskText) => show(saved),
				onconflict: () => reloadPeek(repo, number)
			})
		: undefined}
	onsave={canEdit ? save : undefined}
>
	{#snippet note()}
		{#if entry.inline}
			<a
				href={threads.length
					? reviewThreadPath(repo, number, threads[0])
					: `${itemPagePath(repo, number, 'pr')}/${FILES_TAB}`}
				class="truncate text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
				>· {entry.inline} on the diff</a
			>
		{/if}
	{/snippet}
	{#if isReview && entry.inline}
		{#if threadsQ.isPending}
			<Skeleton class="mt-2 h-20 rounded-xl" />
		{:else if threads.length}
			<div class="mt-2 grid grid-cols-1 gap-2">
				{#each threads as thread (thread.id)}
					<ReviewThread
						{thread}
						onchanged={refreshThreads}
						diffHref={reviewThreadPath(repo, number, thread)}
					/>
				{/each}
			</div>
		{/if}
	{/if}
</Comment>
