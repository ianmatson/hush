<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import { prefersReducedMotion } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { canEditFields, itemFieldEditor, shownFields } from '$lib/item-field-editor.svelte';
	import { profileUrl, teamUrl } from '$lib/shared/github-links';
	import { reviewerKey } from '$lib/shared/item-fields';
	import { reviewOf } from '$lib/review-state';
	import { cn } from '$lib/utils';
	import type { CheckState, PeekDTO } from '$lib/shared/types';
	import { ciWord } from '$lib/shared/ci';
	import { GH_ACTIONS } from '$lib/shared/actions';
	import { acting, sendAction } from '$lib/gh-act.svelte';
	import { Button } from '$lib/components/ui/button';
	import PeekFiles from './peek-files.svelte';
	import ItemFieldPicker from './item-field-picker.svelte';
	import { FIELD_BADGE } from './field-badge';
	import GhLink from './gh-link.svelte';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleX from '@lucide/svelte/icons/circle-x';
	import CircleDashed from '@lucide/svelte/icons/circle-dashed';
	import CircleMinus from '@lucide/svelte/icons/circle-minus';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import Users from '@lucide/svelte/icons/users';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Clock from '@lucide/svelte/icons/clock';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';

	type Status = { icon: Component; tone: string; title: string };

	let { p, pr, showFiles }: { p: PeekDTO; pr: NonNullable<PeekDTO['pr']>; showFiles: boolean } =
		$props();

	const CHECK: Record<CheckState, { icon: Component; tone: string; label: string }> = {
		failure: { icon: CircleX, tone: 'text-signal-fail', label: 'failed' },
		pending: { icon: CircleDashed, tone: 'text-signal-warn', label: 'running' },
		neutral: { icon: CircleMinus, tone: 'text-muted-foreground', label: 'skipped' },
		success: { icon: CircleCheck, tone: 'text-signal-merge', label: 'passed' }
	};
	const CHECK_STATUS: Record<CheckState, Status> = {
		failure: { ...CHECK.failure, title: 'Some checks failed' },
		pending: { ...CHECK.pending, title: 'Checks are running' },
		neutral: { ...CHECK.neutral, title: 'Checks were skipped' },
		success: { ...CHECK.success, title: 'All checks passed' }
	};
	const REVIEW_STATUS: Record<string, Status> = {
		APPROVED: { icon: CircleCheck, tone: 'text-signal-merge', title: 'Approved' },
		CHANGES_REQUESTED: { icon: CircleX, tone: 'text-signal-fail', title: 'Changes requested' },
		REVIEW_REQUIRED: { icon: CircleDot, tone: 'text-signal-warn', title: 'Review required' }
	};
	const NO_DECISION: Status = {
		icon: CircleDot,
		tone: 'text-muted-foreground',
		title: 'No review decision'
	};
	const CHECK_ORDER = ['failure', 'pending', 'success', 'neutral'] as const;

	let open = $state<Record<'reviews' | 'checks', boolean>>({ reviews: false, checks: false });
	let allChecks = $state(false);

	const isOpen = $derived(p.state === 'open');
	const waitingRuns = $derived(isOpen ? (p.can.pr?.runsAwaitingApproval ?? 0) : 0);
	const reviewerEditor = itemFieldEditor(() => p, 'reviewers');
	const canRequest = $derived(isOpen && canEditFields(p));
	const requested = $derived(shownFields(p).pr?.requested ?? []);
	const reviewStatus = $derived(
		REVIEW_STATUS[pr.reviewDecision ?? ''] ??
			(pr.reviews.length || requested.length
				? NO_DECISION
				: { ...NO_DECISION, title: 'No reviews yet' })
	);
	const reviewDetail = $derived(
		[
			plural(pr.reviews.filter((r) => r.state === 'APPROVED').length, 'approval'),
			plural(pr.reviews.filter((r) => r.state === 'CHANGES_REQUESTED').length, 'change request'),
			requested.length ? `${requested.length} requested` : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
	const checkCounts = $derived(
		CHECK_ORDER.map((s) => ({ s, n: pr.checks.filter((c) => c.state === s).length })).filter(
			(x) => x.n
		)
	);
	const checkStatus = $derived(CHECK_STATUS[ciWord(pr.ci) ?? checkCounts[0]?.s ?? 'success']);
	const shownChecks = $derived(
		allChecks ? pr.checks : pr.checks.filter((c) => c.state === 'failure' || c.state === 'pending')
	);

	function plural(n: number, word: string) {
		return n ? `${n} ${word}${n === 1 ? '' : 's'}` : '';
	}
</script>

{#snippet avatar(src: string | null, team = false)}
	{#if src}
		<img
			{src}
			alt=""
			class={cn('size-5 shrink-0 bg-muted', team ? 'rounded-md' : 'rounded-full')}
			loading="lazy"
		/>
	{:else if team}
		<Users class="size-5 shrink-0 p-0.5 text-muted-foreground" />
	{:else}
		<span class="size-5 shrink-0 rounded-full border border-dashed"></span>
	{/if}
{/snippet}

{#snippet row(
	status: Status,
	detail: string,
	key?: 'reviews' | 'checks',
	body?: Snippet,
	action?: Snippet
)}
	{@const Icon = status.icon}
	<div class="grid min-w-0 grid-cols-[minmax(0,1fr)] border-t first:border-t-0">
		{#if key && body}
			<div class="flex min-w-0 items-center hover:bg-muted/60">
				<button
					type="button"
					class="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left"
					aria-expanded={open[key]}
					onclick={() => (open[key] = !open[key])}
				>
					<Icon class={cn('size-4 shrink-0', status.tone)} />
					<span class="grid min-w-0 flex-1">
						<span class="font-medium">{status.title}</span>
						{#if detail}<span class="truncate text-xs text-muted-foreground">{detail}</span>{/if}
					</span>
					<ChevronRight
						class={cn(
							'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
							open[key] && 'rotate-90'
						)}
					/>
				</button>
				{#if action}
					<div class="shrink-0 pr-3">{@render action()}</div>
				{/if}
			</div>
			{#if open[key]}
				<div
					class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 px-3 pb-2.5 pl-9"
					transition:slide={{ duration: prefersReducedMotion.current ? 0 : 160, easing: cubicOut }}
				>
					{@render body()}
				</div>
			{/if}
		{:else}
			<div class="flex items-center gap-2.5 px-3 py-2.5">
				<Icon class={cn('size-4 shrink-0', status.tone)} />
				<span class="grid min-w-0 flex-1">
					<span class="font-medium">{status.title}</span>
					{#if detail}<span class="text-xs text-muted-foreground">{detail}</span>{/if}
				</span>
				{#if action}
					<div class="shrink-0">{@render action()}</div>
				{/if}
			</div>
		{/if}
	</div>
{/snippet}

{#snippet requestReview()}
	<ItemFieldPicker
		label="Reviewers"
		chosenHeading="Requested"
		tip="Request a review"
		options={reviewerEditor.options}
		selected={reviewerEditor.chosen}
		loading={reviewerEditor.loading}
		error={reviewerEditor.error}
		bind:search={reviewerEditor.search}
		bind:open={reviewerEditor.open}
		ontoggle={reviewerEditor.toggle}
		triggerClass={FIELD_BADGE}
	>
		{#snippet trigger()}<UserPlus class="size-3.5" />Request{/snippet}
	</ItemFieldPicker>
{/snippet}

{#snippet approveRuns()}
	<Button
		size="sm"
		variant="outline"
		disabled={!!acting.id}
		onclick={() => sendAction(p, 'approve_runs')}
	>
		{#if acting.id === 'approve_runs'}<LoaderCircle class="animate-spin" />{/if}
		{GH_ACTIONS.approve_runs.label}
	</Button>
{/snippet}

{#snippet reviewList()}
	{#each pr.reviews as r (r.who.login)}
		{@const rv = reviewOf(r.state)}
		<div class="flex items-center gap-2">
			<GhLink href={profileUrl(r.who.login, r.who.bot)} class="flex min-w-0 items-center gap-2"
				>{@render avatar(r.who.avatar)}<span class="truncate">{r.who.login}</span></GhLink
			>
			<span class={cn('ml-auto shrink-0 text-xs', rv.tone)}>{rv.label}</span>
		</div>
	{/each}
	{#each requested as r (reviewerKey(r))}
		{@const href = r.team ? (r.slug ? teamUrl(r.slug) : null) : profileUrl(r.name)}
		<div class="flex items-center gap-2">
			{#if href}
				<GhLink {href} class="flex min-w-0 items-center gap-2"
					>{@render avatar(r.avatar, r.team)}<span class="truncate">{r.name}</span></GhLink
				>
			{:else}
				<span class="flex min-w-0 items-center gap-2"
					>{@render avatar(r.avatar, r.team)}<span class="truncate">{r.name}</span></span
				>
			{/if}
			<span class="ml-auto shrink-0 text-xs text-muted-foreground">requested</span>
		</div>
	{/each}
	{#if !pr.reviews.length && !requested.length}
		<p class="text-muted-foreground">No approvals, change requests, or review requests.</p>
	{/if}
{/snippet}

{#snippet checkList()}
	{#each shownChecks as c, k (k)}
		{@const ci = CHECK[c.state]}
		<a
			href={c.url ?? p.url + '/checks'}
			target="_blank"
			rel="noreferrer"
			class="-mx-1 flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-muted"
		>
			<ci.icon class={cn('size-4 shrink-0', ci.tone)} />
			<span class="truncate">{c.name}</span>
		</a>
	{/each}
	{#if allChecks || shownChecks.length < pr.checks.length}
		<button
			type="button"
			class="justify-self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
			onclick={() => (allChecks = !allChecks)}
		>
			{allChecks ? 'Show only failed and running' : `Show all ${pr.checks.length}`}
		</button>
	{/if}
	{#if pr.checksTotal > pr.checks.length}
		<a
			href="{p.url}/checks"
			target="_blank"
			rel="noreferrer"
			class="justify-self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
			>All {pr.checksTotal} checks on GitHub</a
		>
	{/if}
{/snippet}

<section
	class="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-xl border text-[0.8rem]"
	aria-label="Merge status"
>
	{@render row(
		reviewStatus,
		reviewDetail,
		'reviews',
		reviewList,
		canRequest ? requestReview : undefined
	)}
	{#if pr.checksTotal}
		{@render row(
			checkStatus,
			checkCounts.map(({ s, n }) => `${n} ${CHECK[s].label}`).join(', '),
			'checks',
			checkList
		)}
	{/if}
	{#if waitingRuns}
		{@render row(
			{
				icon: Clock,
				tone: 'text-signal-warn',
				title: `${waitingRuns} ${waitingRuns === 1 ? 'workflow waits' : 'workflows wait'} for approval`
			},
			'A maintainer must approve workflows from this contributor.',
			undefined,
			undefined,
			approveRuns
		)}
	{/if}
	{#if isOpen && pr.mergeable === 'CONFLICTING'}
		{@render row(
			{ icon: TriangleAlert, tone: 'text-signal-fail', title: 'This branch has merge conflicts' },
			''
		)}
	{:else if isOpen && pr.mergeable === 'MERGEABLE'}
		{@render row(
			{ icon: CircleCheck, tone: 'text-signal-merge', title: 'No conflicts with the base branch' },
			''
		)}
	{/if}
	{#if isOpen && pr.openThreads}
		{@render row(
			{
				icon: MessageSquare,
				tone: 'text-signal-reply',
				title: `${pr.openThreads} unresolved review ${pr.openThreads === 1 ? 'thread' : 'threads'}`
			},
			''
		)}
	{/if}
	{#if showFiles && pr.files}
		<div class="border-t px-3 py-2.5">
			<PeekFiles
				repo={p.repo}
				number={p.number}
				head={p.can.pr?.headOid ?? ''}
				changedFiles={pr.files}
			/>
		</div>
	{/if}
</section>
