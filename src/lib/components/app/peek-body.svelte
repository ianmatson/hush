<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { setAttachTarget } from '$lib/attachments.svelte';
	import { setSuggestSource } from '$lib/comment-suggest.svelte';
	import { suggestionsFromGitHub } from '$lib/github-suggestions.svelte';
	import { sanitize } from '$lib/html';
	import { externalFact } from '$lib/item-facts';
	import { headOf } from '$lib/item-head';
	import { SLOW_MS, fold, rise } from '$lib/motion';
	import { reloadPeek, updatePeek } from '$lib/peek-cache';
	import { keys, meQuery, peekQuery, refetchUnlessLive } from '$lib/queries';
	import { ReactionState } from '$lib/reactions.svelte';
	import { followWhileGrowing, keepInPlace } from '$lib/scroll-anchor';
	import { canAttach } from '$lib/shared/attachments';
	import { hiddenOlderCount, withOlderPage } from '$lib/shared/peek-timeline';
	import { rowShows } from '$lib/shared/row-parts';
	import { subjectKey } from '$lib/shared/subject';
	import type { DashItem } from '$lib/shared/types';
	import { taskCheckboxes, type SavedTaskText } from '$lib/task-checkboxes';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import CloudAlert from '@lucide/svelte/icons/cloud-alert';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import CommentBox from './comment-box.svelte';
	import EmptyState from './empty-state.svelte';
	import GhLink from './gh-link.svelte';
	import ItemHeader from './item-header.svelte';
	import Notice from './notice.svelte';
	import PeekFields from './peek-fields.svelte';
	import PeekMergeStatus from './peek-merge-status.svelte';
	import PeekSlack from './peek-slack.svelte';
	import ReactionBar from './reaction-bar.svelte';
	import RetryButton from './retry-button.svelte';
	import TimelineEntry from './timeline-entry.svelte';

	let {
		repo,
		number,
		item,
		page = false,
		aside
	}: { repo: string; number: number; item?: DashItem; page?: boolean; aside?: Snippet } = $props();

	const me = createQuery(meQuery);
	const q = createQuery(() => peekQuery(repo, number));
	const p = $derived(q.data);
	const head = $derived(p ?? (item && headOf(item)));
	const external = $derived(
		head && rowShows(me.data?.settings.rows, head.kind, 'external')
			? externalFact(head.authorAssociation, head.author.bot)
			: null
	);
	const subject = $derived(subjectKey(repo, number));
	const measure = $derived(
		page && cn('mx-auto max-w-4xl', head?.kind === 'pr' && 'lg:max-w-(--page-max-w)')
	);
	setAttachTarget(() => ({ repo, allowed: canAttach(p?.can.permission ?? null) }));
	setSuggestSource(suggestionsFromGitHub(() => ({ repo, number })));

	const reactions = new ReactionState(() => p?.reactions);
	const descriptionTasks = $derived(
		p?.can.update
			? taskCheckboxes({
					id: p.can.id,
					markdown: p.body,
					onsaved: (saved: SavedTaskText) => {
						updatePeek(repo, number, (old) => ({ ...old, ...saved }));
						refetchUnlessLive(keys.items);
					},
					onconflict: () => reloadPeek(repo, number)
				})
			: undefined
	);

	let end = $state<HTMLElement | null>(null);
	let shownEntryCount: number | null = null;
	let shownNewestId: string | undefined;
	$effect.pre(() => {
		const entries = p?.timeline.items;
		if (!entries) return;
		const newestId = entries.at(-1)?.id;
		const entryAdded =
			shownEntryCount !== null && entries.length > shownEntryCount && newestId !== shownNewestId;
		shownEntryCount = entries.length;
		shownNewestId = newestId;
		if (entryAdded && end) untrack(() => followWhileGrowing(end!, SLOW_MS));
	});

	const hiddenOlder = $derived(p ? hiddenOlderCount(p) : 0);
	let older = $state<{ subject: string; loading: boolean; error?: string } | null>(null);
	const olderHere = $derived(older?.subject === subject ? older : null);
	let prependingOlder = $state(false);
	let timeline = $state<HTMLElement | null>(null);

	async function loadOlder(before: string) {
		const forSubject = subject;
		older = { subject: forSubject, loading: true };
		try {
			const olderPage = await api.peekOlder(repo, number, before);
			prependingOlder = true;
			const oldestShown = timeline?.querySelector('[data-peek-entry]');
			await keepInPlace(
				() => oldestShown,
				() => updatePeek(repo, number, (old) => withOlderPage(old, before, olderPage))
			);
			older = null;
		} catch (err) {
			older = { subject: forSubject, loading: false, error: (err as Error).message };
		} finally {
			prependingOlder = false;
		}
	}
</script>

{#if p && q.isError}
	<div class={cn('px-4 pt-4', measure)}>
		<Notice tone="bad" title="Could not refresh this item">
			{q.error.message}
			{#snippet actions()}<RetryButton query={q} size="xs" />{/snippet}
		</Notice>
	</div>
{/if}

<article
	class={cn(
		'grid grid-cols-1 gap-6 p-4 pb-6',
		measure,
		page && 'sm:pt-6',
		page &&
			head?.kind === 'pr' &&
			'lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10'
	)}
	data-item-ready={subject}
	aria-busy={q.isPending}
>
	{#if head}
		<ItemHeader {head} {item} {page} {external}>
			{#snippet corner()}
				<PeekSlack {repo} {number} kind={head.kind} class="ml-auto" />
			{/snippet}
			{#snippet fields()}
				{#if p}
					<PeekFields {p} />
				{:else}
					<div class="flex h-6 animate-late gap-1.5" aria-hidden="true">
						<Skeleton class="h-6 w-28 rounded-full" />
						<Skeleton class="h-6 w-20 rounded-full" />
					</div>
				{/if}
			{/snippet}
		</ItemHeader>
	{:else if q.isPending}
		<header data-item-header class="grid animate-late gap-3">
			<Skeleton class="h-5.5 w-48" />
			<Skeleton class="h-7 w-4/5" />
			<Skeleton class="h-4 w-1/2" />
		</header>
	{/if}

	{#if p}
		{#if p.pr}
			<div
				class={cn(
					'grid grid-cols-1 content-start gap-4',
					page &&
						'lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:max-h-[calc(100dvh-var(--header-h)-3rem)] lg:self-start lg:overflow-y-auto lg:p-0.5'
				)}
				in:rise={{ y: 0 }}
			>
				<PeekMergeStatus {p} pr={p.pr} {page} />
				{@render aside?.()}
			</div>
		{/if}

		<section aria-label="Description" in:rise={{ y: 0 }}>
			{#if p.html.trim()}
				<div class="gh-html" {@attach descriptionTasks}>
					{@html sanitize(p.html, { editableTasks: !!descriptionTasks })}
				</div>
			{:else}
				<p class="text-ui text-muted-foreground">No description.</p>
			{/if}
			{#if p.reactions}<ReactionBar {reactions} class="mt-3" />{/if}
		</section>

		<section
			aria-label="Activity"
			class="grid grid-cols-1 content-start gap-5 border-t border-hairline pt-5"
			bind:this={timeline}
			in:rise={{ y: 0 }}
		>
			{#if p.timeline.before}
				{@const before = p.timeline.before}
				<div class="flex items-center gap-2">
					<Button
						size="sm"
						variant="outline"
						disabled={olderHere?.loading}
						onclick={() => loadOlder(before)}
					>
						{#if olderHere?.loading}<LoaderCircle class="animate-spin" />{/if}
						Show older activity
					</Button>
					{#if olderHere?.error}
						<p class="text-xs text-signal-fail" role="alert">{olderHere.error}</p>
					{/if}
				</div>
			{:else if hiddenOlder}
				<GhLink href={p.url} class="justify-self-start text-xs text-muted-foreground"
					>{hiddenOlder} older on GitHub</GhLink
				>
			{/if}
			{#each p.timeline.items as entry (entry.url)}
				<div data-peek-entry in:fold={{ duration: prependingOlder ? 0 : SLOW_MS }}>
					<TimelineEntry {entry} {repo} {number} />
				</div>
			{/each}
			<CommentBox {p} />
			<div bind:this={end} class="-mt-5"></div>
		</section>
	{:else if q.isError}
		<EmptyState icon={CloudAlert} title="Could not load this item" class="py-12">
			{q.error.message}
			{#snippet action()}<RetryButton query={q} />{/snippet}
		</EmptyState>
	{:else}
		<div class="grid animate-late gap-3" aria-hidden="true">
			{#if head?.kind !== 'issue'}<Skeleton class="mb-3 h-30 w-full rounded-xl" />{/if}
			<Skeleton class="h-4 w-full" />
			<Skeleton class="h-4 w-11/12" />
			<Skeleton class="h-4 w-3/5" />
		</div>
	{/if}
</article>
