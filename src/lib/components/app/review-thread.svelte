<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '$lib/api';
	import { clearSentDraft, loadDraft, saveDraft } from '$lib/drafts';
	import { withProgress } from '$lib/progress-toast';
	import { threadElementId, type ReviewThread } from '$lib/shared/diff';
	import { counted } from '$lib/shared/text';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Comment from './comment.svelte';
	import Composer from './composer.svelte';
	import DiffExcerpt from './diff-excerpt.svelte';
	import Disclosure from './disclosure.svelte';
	import Fact from './fact.svelte';
	import FilePath from './file-path.svelte';
	import GhLink from './gh-link.svelte';

	let {
		thread,
		onchanged,
		diffHref,
		highlighted = false
	}: {
		thread: ReviewThread;
		onchanged: () => Promise<unknown>;
		diffHref?: string;
		highlighted?: boolean;
	} = $props();

	let open = $state(untrack(() => !thread.resolved || highlighted));
	$effect(() => {
		if (highlighted) open = true;
	});

	const replyKey = $derived(`reply:${thread.id}`);
	let reply = $state(untrack(() => loadDraft(replyKey)));
	$effect(() => saveDraft(replyKey, reply));
	let replying = $state(false);
	let resolving = $state(false);

	const hiddenComments = $derived(thread.totalComments - thread.comments.length);
	const isPending = $derived(thread.comments.some((c) => c.pending));
	const canToggle = $derived(thread.resolved ? thread.canUnresolve : thread.canResolve);
	const summary = $derived(
		`${thread.comments[0]?.author.login ?? 'someone'} · ${counted(thread.totalComments, 'comment')}`
	);

	const change = (pending: string, done: string, work: () => Promise<unknown>) =>
		withProgress(pending, done, async () => {
			await work();
			await onchanged();
		});

	const saveComment = (id: string) => (text: string) =>
		change('Saving comment…', 'Comment saved', () => api.editReviewComment(id, text));

	const removeComment = (id: string) => () =>
		change('Deleting comment…', 'Comment deleted', () => api.editReviewComment(id, null));

	async function sendReply() {
		const sent = reply;
		const sentKey = replyKey;
		replying = true;
		const posted = await change('Posting reply…', 'Reply posted', () =>
			api.replyToThread(thread.id, sent.trim())
		);
		replying = false;
		if (!posted) return;
		clearSentDraft(sentKey, sent);
		if (replyKey === sentKey && reply === sent) reply = '';
	}

	async function toggleResolved() {
		const resolve = !thread.resolved;
		resolving = true;
		const toggled = resolve
			? await change('Resolving…', 'Conversation resolved', () =>
					api.setThreadResolved(thread.id, true)
				)
			: await change('Reopening…', 'Conversation reopened', () =>
					api.setThreadResolved(thread.id, false)
				);
		resolving = false;
		if (toggled) open = !resolve;
	}
</script>

<section
	id={diffHref ? undefined : threadElementId(thread.id)}
	aria-label="Review thread"
	class={cn(
		'min-w-0 rounded-xl bg-background font-sans text-ui whitespace-normal shadow-raised [--surface:var(--background)]',
		highlighted && 'ring-3 ring-signal-review/40'
	)}
>
	<Disclosure bind:open label="{summary} in {thread.path}" class="rounded-xl">
		{#snippet header()}
			{#if diffHref}
				<FilePath path={thread.path} href={diffHref} />
			{:else}
				<span class="truncate text-xs text-muted-foreground">{summary}</span>
			{/if}
			{#if thread.fileLevel}<Fact label="On the file" tone="muted" />{/if}
			{#if thread.outdated}<Fact label="Outdated" tone="warn" />{/if}
			{#if isPending}<Fact label="Pending" tone="new" filled />{/if}
		{/snippet}
		{#snippet controls()}
			{#if canToggle}
				<Button
					size="xs"
					variant="ghost"
					class={cn(
						'touch-target relative',
						thread.resolved ? 'text-signal-merge hover:text-signal-merge' : 'text-muted-foreground'
					)}
					aria-pressed={thread.resolved}
					disabled={resolving}
					onclick={toggleResolved}
				>
					{#if resolving}<LoaderCircle class="animate-spin" />{:else}<CircleCheck />{/if}
					{thread.resolved ? 'Resolved' : 'Resolve'}
				</Button>
			{:else if thread.resolved}
				<Fact label="Resolved" tone="good" icon={CircleCheck} />
			{/if}
		{/snippet}
		{#if diffHref && thread.excerpt.length}
			<DiffExcerpt lines={thread.excerpt} path={thread.path} class="border-t border-hairline" />
		{/if}
		<div class="grid grid-cols-1 gap-4 border-t border-hairline p-3">
			{#each thread.comments as comment (comment.id)}
				<Comment
					{...comment}
					onsave={comment.canEdit ? saveComment(comment.id) : undefined}
					onremove={comment.canDelete ? removeComment(comment.id) : undefined}
				/>
			{/each}
			{#if hiddenComments > 0}
				<GhLink
					href={thread.comments.at(-1)?.url ?? ''}
					class="ml-8.5 justify-self-start text-xs text-muted-foreground"
					>{hiddenComments} more on GitHub</GhLink
				>
			{/if}
			{#if thread.canReply}
				<Composer
					bind:text={reply}
					label="Reply to the thread"
					placeholder="Reply…"
					send="Reply"
					sending={replying}
					compact
					onsend={sendReply}
				/>
			{/if}
		</div>
	</Disclosure>
</section>
