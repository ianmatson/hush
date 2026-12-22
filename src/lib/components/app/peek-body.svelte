<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { followWhileGrowing, keepInPlace, revealEntry } from '$lib/reveal';
	import {
		meQuery,
		peekQuery,
		queryClient,
		refetchUnlessLive,
		reviewThreadsQuery
	} from '$lib/queries';
	import { taskCheckboxes, type SavedTaskText } from '$lib/task-checkboxes';
	import { keys } from '$lib/queries';
	import { api } from '$lib/api';
	import { hiddenOlderCount, withOlderPage } from '$lib/shared/peek-timeline';
	import { setAttachTarget } from '$lib/attachments.svelte';
	import { setCommentSubject } from '$lib/comment-suggest.svelte';
	import { canAttach } from '$lib/shared/attachments';
	import { threadsByReview } from '$lib/shared/diff';
	import { reviewThreadPath } from '$lib/shared/in-app-links';
	import { externalContributor } from '$lib/shared/contributors';
	import { rowShows } from '$lib/shared/row-parts';
	import { subjectKey } from '$lib/shared/subject';
	import { sanitize } from '$lib/html';
	import { STATE, shownStateOf, stateIcon } from '$lib/item-state';
	import { ago } from '$lib/time';
	import { cn } from '$lib/utils';
	import type { PeekDTO, PeekEntry } from '$lib/shared/types';
	import { REVIEW, reviewOf } from '$lib/review-state';
	import CommentBox from './comment-box.svelte';
	import CommentEditor from './comment-editor.svelte';
	import PeekSlack from './peek-slack.svelte';
	import PeekMergeStatus from './peek-merge-status.svelte';
	import PeekFields from './peek-fields.svelte';
	import ReactionBar from './reaction-bar.svelte';
	import ReviewThread from './review-thread.svelte';
	import ExternalBadge from './external-badge.svelte';
	import GhLink from './gh-link.svelte';
	import { branchUrl, profileUrl } from '$lib/shared/github-links';
	import { FILES_TAB, itemPagePath } from '$lib/shared/item-page';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Tip from './tip.svelte';

	/** The contents of the peek panel: one PR or issue, fetched when shown. */
	let {
		repo,
		number,
		showFiles = true
	}: { repo: string; number: number; showFiles?: boolean } = $props();

	const q = createQuery(() => peekQuery(repo, number));
	const me = createQuery(meQuery);
	setAttachTarget(() => ({ repo, allowed: canAttach(q.data?.can.permission ?? null) }));
	setCommentSubject(() => ({ repo, number }));
	const hasReviewsOnDiff = $derived(
		q.data?.kind === 'pr' && q.data.timeline.items.some((e) => e.type === 'review' && e.inline)
	);
	const threadsQ = createQuery(() => ({
		...reviewThreadsQuery(repo, number),
		enabled: hasReviewsOnDiff
	}));
	const threadsOfReview = $derived(threadsByReview(threadsQ.data?.threads ?? []));
	function refreshThreads() {
		void queryClient.invalidateQueries({ queryKey: keys.peek(repo, number) });
		return queryClient.refetchQueries({ queryKey: keys.reviewThreads(repo, number) });
	}
	const external = $derived(
		q.data && rowShows(me.data?.settings.rows, q.data.kind, 'external')
			? externalContributor(q.data.authorAssociation, q.data.author.bot)
			: null
	);
	let composerEnd = $state<HTMLElement | null>(null);
	let shownEntryCount: number | null = null;
	let shownNewestId: string | undefined;
	$effect.pre(() => {
		const items = q.data?.timeline.items;
		if (!items) return;
		const newestId = items.at(-1)?.id;
		const entryAdded =
			shownEntryCount !== null && items.length > shownEntryCount && newestId !== shownNewestId;
		shownEntryCount = items.length;
		shownNewestId = newestId;
		if (entryAdded && composerEnd) untrack(() => followWhileGrowing(composerEnd!));
	});
	function updatePeek(change: (old: PeekDTO) => PeekDTO) {
		queryClient.setQueryData<PeekDTO>(keys.peek(repo, number), (old) => old && change(old));
		refetchUnlessLive(keys.items);
	}
	const reloadPeek = () => queryClient.invalidateQueries({ queryKey: keys.peek(repo, number) });
	const descriptionTasks = (id: string, markdown: string) =>
		taskCheckboxes({
			id,
			markdown,
			onsaved: ({ body, html }: SavedTaskText) => updatePeek((old) => ({ ...old, body, html })),
			onconflict: reloadPeek
		});
	const entryTasks = (id: string, markdown: string) =>
		taskCheckboxes({
			id,
			markdown,
			onsaved: (saved: SavedTaskText) =>
				updatePeek((old) => ({
					...old,
					timeline: {
						...old.timeline,
						items: old.timeline.items.map((item) => (item.id === id ? { ...item, ...saved } : item))
					}
				})),
			onconflict: reloadPeek
		});
	const shownSubject = $derived(subjectKey(repo, number));
	const hiddenOlder = $derived(q.data ? hiddenOlderCount(q.data) : 0);
	let olderLoadingFor = $state<string | null>(null);
	let prependingOlder = $state(false);
	let activity = $state<HTMLElement | null>(null);
	let olderError = $state<{ subject: string; message: string } | null>(null);
	async function loadOlder(before: string | null) {
		const subject = shownSubject;
		const queryKey = keys.peek(repo, number);
		if (!before || olderLoadingFor === subject) return;
		olderLoadingFor = subject;
		olderError = null;
		try {
			const page = await api.peekOlder(repo, number, before);
			prependingOlder = true;
			await keepInPlace(activity?.querySelector('[data-peek-entry]') ?? null, () =>
				queryClient.setQueryData<PeekDTO>(
					queryKey,
					(old) => old && withOlderPage(old, before, page)
				)
			);
		} catch (err) {
			olderError = { subject, message: (err as Error).message };
		} finally {
			olderLoadingFor = null;
			prependingOlder = false;
		}
	}
	let editingId = $state<string | null>(null);
	let editTrigger: HTMLButtonElement | null = null;
	function closeEditor() {
		editingId = null;
		void tick().then(() => editTrigger?.focus());
	}

	const entryVerb = (e: PeekEntry) =>
		e.type === 'comment' ? 'commented' : reviewOf(e.state).label;
</script>

{#snippet avatar(src: string | null, size = 'size-5')}
	{#if src}
		<img {src} alt="" class={cn(size, 'shrink-0 rounded-full bg-muted')} loading="lazy" />
	{:else}
		<span class={cn(size, 'shrink-0 rounded-full bg-muted')}></span>
	{/if}
{/snippet}

{#if q.isPending}
	<div class="grid gap-3 p-4" data-item-ready={subjectKey(repo, number)}>
		<Skeleton class="h-5 w-24" />
		<Skeleton class="h-6 w-4/5" />
		<Skeleton class="h-4 w-1/2" />
		<Skeleton class="mt-4 h-24 w-full" />
		<Skeleton class="h-16 w-full" />
	</div>
{:else if q.isError}
	<div class="p-4 text-sm" data-item-ready={subjectKey(repo, number)}>
		<p class="font-medium">Hush cannot show this item.</p>
		<p class="mt-1 text-muted-foreground">{q.error.message}</p>
	</div>
{:else if q.data}
	{@const p = q.data}
	{@const st = STATE[shownStateOf(p)]}
	{@const Icon = stateIcon(p)}
	<article class="grid gap-5 p-4 pb-6" data-item-ready={subjectKey(repo, number)}>
		<header class="grid grid-cols-1 gap-2">
			<div class="flex flex-wrap items-center gap-2 text-xs">
				<span class={cn('flex items-center gap-1 rounded-full px-2 py-0.5 font-medium', st.tone)}
					><Icon class="size-3.5" />{st.label}</span
				>
				<a
					class="font-mono text-muted-foreground hover:text-foreground hover:underline"
					href={p.url}
					target="_blank"
					rel="noreferrer">{p.repo}#{p.number}</a
				>
				{#if p.kind === 'pr' || p.kind === 'issue'}
					<PeekSlack {repo} {number} kind={p.kind} class="ml-auto" />
				{/if}
			</div>
			<h2 class="text-base leading-snug font-semibold text-balance">
				<a class="hover:underline" href={p.url} target="_blank" rel="noreferrer">{p.title}</a>
			</h2>
			<div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
				<GhLink
					href={profileUrl(p.author.login, p.author.bot)}
					class="flex items-center gap-1.5 text-foreground"
					>{@render avatar(p.author.avatar, 'size-4')}{p.author.login}</GhLink
				>
				{#if external}<ExternalBadge contributor={external} class="py-0 text-[0.7rem]" />{/if}
				<span>opened {ago(p.createdAt)}</span>
				{#if p.pr}
					<span class="opacity-50">·</span>
					<a
						href="{itemPagePath(p.repo, p.number, 'pr')}/{FILES_TAB}"
						class="flex items-center gap-2 underline-offset-2 hover:text-foreground hover:underline"
					>
						<span class="text-signal-merge tabular-nums">+{p.pr.additions}</span>
						<span class="text-signal-fail tabular-nums">−{p.pr.deletions}</span>
						<span>{p.pr.files} {p.pr.files === 1 ? 'file' : 'files'}</span>
					</a>
				{/if}
			</div>
			{#if p.pr}
				{@const { base, head, headRepo } = p.pr}
				{@const fromFork = !!headRepo && headRepo !== p.repo}
				{@const headLabel = fromFork ? `${headRepo?.split('/')[0]}:${head}` : head}
				<Tip focusable={false} onlyWhenTruncated text="{base} ← {headLabel}">
					{#snippet children(props)}
						<p
							{...props}
							class="w-fit max-w-full truncate font-mono text-[0.7rem] text-muted-foreground"
						>
							<GhLink href={branchUrl(p.repo, base)}>{base}</GhLink> ←
							{#if headRepo}<GhLink href={branchUrl(headRepo, head)}>{headLabel}</GhLink
								>{:else}{headLabel}{/if}
						</p>
					{/snippet}
				</Tip>
			{/if}
			<PeekFields {p} />
		</header>

		{#if p.pr}
			<PeekMergeStatus {p} pr={p.pr} {showFiles} />
		{/if}

		<section>
			{#if p.html.trim()}
				{#if p.can.update}
					<div class="gh-html" {@attach descriptionTasks(p.can.id, p.body)}>
						{@html sanitize(p.html, { editableTasks: true })}
					</div>
				{:else}
					<div class="gh-html">{@html sanitize(p.html)}</div>
				{/if}
			{:else}
				<p class="text-sm text-muted-foreground italic">No description.</p>
			{/if}
			{#if p.reactions}<ReactionBar r={p.reactions} class="mt-3" />{/if}
		</section>

		<section class="grid" bind:this={activity}>
			<h3 class="mb-3 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
				<MessageSquare class="size-3.5" />Activity
				{#if p.timeline.before}
					<button
						type="button"
						class="ml-auto font-normal underline-offset-2 hover:text-foreground hover:underline disabled:opacity-50"
						disabled={olderLoadingFor === shownSubject}
						onclick={() => loadOlder(p.timeline.before)}
					>
						{olderLoadingFor === shownSubject ? 'Loading…' : 'Show older'}
					</button>
				{:else if hiddenOlder}
					<a
						href={p.url}
						target="_blank"
						rel="noreferrer"
						class="ml-auto flex items-center gap-1 font-normal hover:text-foreground"
						>{hiddenOlder} older on GitHub<ExternalLink class="size-3" /></a
					>
				{/if}
			</h3>
			{#if olderError?.subject === shownSubject}
				<p class="pb-3 text-xs text-signal-fail" role="alert">
					Could not load older activity: {olderError.message}
				</p>
			{/if}
			{#if !p.timeline.items.length}
				<p
					class="pb-3 text-sm text-muted-foreground"
					out:slide={{ duration: 200, easing: cubicOut }}
				>
					No comments yet.
				</p>
			{/if}
			{#each p.timeline.items as e (e.url)}
				{@const tone = e.type === 'review' ? (REVIEW[e.state ?? '']?.tone ?? '') : ''}
				{@const reviewThreads = e.type === 'review' ? (threadsOfReview.get(e.id) ?? []) : []}
				{@const canEdit =
					e.canEdit && typeof e.body === 'string' && (e.type !== 'review' || !!e.body.trim())}
				{@const showReactions = e.reactions && (e.html.trim() || e.reactions.groups.length)}
				<div
					class="grid gap-1.5 pb-3"
					data-peek-entry
					in:revealEntry={{ instant: prependingOlder }}
				>
					<div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
						<GhLink
							href={profileUrl(e.author.login, e.author.bot)}
							class="flex min-w-0 items-center gap-2 font-medium"
							>{@render avatar(e.author.avatar)}<span class="truncate">{e.author.login}</span
							></GhLink
						>
						<span class={cn('shrink-0 text-muted-foreground', tone)}>{entryVerb(e)}</span>
						{#if e.inline}
							<span class="shrink-0 text-muted-foreground"
								>· <a
									href={reviewThreads.length
										? reviewThreadPath(p.repo, p.number, reviewThreads[0])
										: `${itemPagePath(p.repo, p.number, 'pr')}/${FILES_TAB}`}
									class="underline-offset-2 hover:text-foreground hover:underline"
									>{e.inline} on the diff</a
								></span
							>
						{/if}
						<a
							href={e.url}
							target="_blank"
							rel="noreferrer"
							class="ml-auto shrink-0 text-muted-foreground tabular-nums hover:text-foreground"
							>{ago(e.at)}</a
						>
					</div>
					{#if editingId === e.id}
						<CommentEditor entry={e} repo={p.repo} number={p.number} onclose={closeEditor} />
					{:else if e.html.trim()}
						<div
							class="gh-html ml-7 rounded-lg bg-muted/50 px-3 py-2"
							{@attach e.canUpdate ? entryTasks(e.id, e.body ?? '') : undefined}
						>
							{@html sanitize(e.html, { editableTasks: !!e.canUpdate })}
						</div>
					{/if}
					{#if showReactions || canEdit}
						<div hidden={editingId === e.id} class="ml-7 flex flex-wrap items-center gap-1">
							{#if showReactions && e.reactions}
								<ReactionBar r={e.reactions} />
							{/if}
							{#if canEdit}
								<Tip text="Edit comment">
									{#snippet children(props)}
										<button
											{...props}
											type="button"
											class="ml-auto flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
											disabled={editingId !== null}
											aria-label="Edit comment"
											aria-expanded={editingId === e.id}
											onclick={(event) => {
												editTrigger = event.currentTarget;
												editingId = e.id;
											}}
										>
											<Pencil class="size-3.5" />
										</button>
									{/snippet}
								</Tip>
							{/if}
						</div>
					{/if}
					{#if e.type === 'review' && e.inline}
						{#if threadsQ.isPending}
							<Skeleton class="ml-7 h-20" />
						{:else if reviewThreads.length}
							<div class="ml-7 grid gap-2">
								{#each reviewThreads as thread (thread.id)}
									<ReviewThread
										{thread}
										onchanged={refreshThreads}
										diffHref={reviewThreadPath(p.repo, p.number, thread)}
									/>
								{/each}
							</div>
						{/if}
					{/if}
				</div>
			{/each}
			<CommentBox {p} />
			<div bind:this={composerEnd}></div>
		</section>
	</article>
{/if}
