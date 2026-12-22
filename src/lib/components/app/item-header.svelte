<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { changesSinceOpening } from '$lib/changes-since-opening.svelte';
	import { changeFact, externalFact, putAsideFacts, reasonFact, staleFact } from '$lib/item-facts';
	import type { ItemHead } from '$lib/item-head';
	import { meQuery } from '$lib/queries';
	import { closedTimeOf } from '$lib/shared/closed-items';
	import { branchUrl, profileUrl } from '$lib/shared/github-links';
	import { itemPagePath } from '$lib/shared/item-page';
	import { rowShows } from '$lib/shared/row-parts';
	import type { DashItem, PeekDTO } from '$lib/shared/types';
	import { ago, exactTime, since } from '$lib/time';
	import { cn } from '$lib/utils';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import GitBranch from '@lucide/svelte/icons/git-branch';
	import CopyButton from './copy-button.svelte';
	import Face from './face.svelte';
	import Fact from './fact.svelte';
	import GhLink from './gh-link.svelte';
	import PeekFields from './peek-fields.svelte';
	import PeekSlack from './peek-slack.svelte';
	import StateBadge from './state-badge.svelte';
	import Tip from './tip.svelte';

	let {
		head,
		loaded,
		item,
		page = false
	}: { head: ItemHead; loaded?: PeekDTO; item?: DashItem; page?: boolean } = $props();

	const me = createQuery(meQuery);
	const changes = changesSinceOpening(() => item);

	const path = $derived(itemPagePath(head.repo, head.number, head.kind));
	const external = $derived(
		rowShows(me.data?.settings.rows, head.kind, 'external')
			? externalFact(head.authorAssociation, head.author.bot)
			: null
	);
	const stale = $derived(item && staleFact(item));
</script>

{#snippet branches(pr: NonNullable<ItemHead['pr']>)}
	{@const { base = '', head: from = '', headRepo } = pr}
	{@const fork = headRepo && headRepo !== head.repo ? `${headRepo.split('/')[0]}:` : ''}
	<div
		class="group/branch flex h-5 min-w-0 items-center gap-1.5 font-mono text-2xs text-muted-foreground"
	>
		<GitBranch class="size-3.5 shrink-0" />
		{#if from}
			<Tip focusable={false} onlyWhenTruncated text="{fork}{from}">
				{#snippet children(props)}
					<span {...props} class="truncate"
						>{#if headRepo}<GhLink href={branchUrl(headRepo, from)}>{fork}{from}</GhLink
							>{:else}{from}{/if}</span
					>
				{/snippet}
			</Tip>
			<CopyButton text={from} label="Copy the branch name" class="-mx-1" />
			<span aria-label="into">→</span>
			<GhLink href={branchUrl(head.repo, base)} class="max-w-1/2 shrink-0 truncate">{base}</GhLink>
		{:else}
			<Skeleton class="h-3 w-48 animate-late" />
		{/if}
	</div>
{/snippet}

<header data-item-header class="grid grid-cols-1 gap-2.5">
	<div class="flex h-6 items-center gap-2 text-xs">
		<StateBadge item={head} />
		<GhLink href={head.url} class="truncate text-muted-foreground"
			>{head.repo} <span class="tabular-nums">#{head.number}</span></GhLink
		>
		<PeekSlack repo={head.repo} number={head.number} kind={head.kind} class="ml-auto" />
	</div>

	{#if page}
		<h1
			class="text-xl leading-snug font-semibold tracking-tight text-pretty wrap-anywhere sm:text-2xl"
		>
			{head.title}
		</h1>
	{:else}
		<h2 class="text-lg leading-snug font-semibold tracking-tight text-pretty wrap-anywhere">
			<a href={path} class="decoration-foreground/30 underline-offset-3 hover:underline"
				>{head.title}</a
			>
		</h2>
	{/if}

	{#if item}
		<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
			{#if item.state === 'open'}
				<Fact {...reasonFact(item)} filled />
				{#if stale}<Fact {...stale} />
				{:else if item.turn !== 'none'}<span class="tabular-nums"
						>for {since(item.waitingSince)}</span
					>{/if}
			{:else}
				<span>{item.turnReason} {ago(closedTimeOf(item))}</span>
			{/if}
			{#each putAsideFacts(item) as fact (fact.label)}<Fact {...fact} />{/each}
			{#each changes.current.changes as change (change.kind + change.text)}
				<Fact {...changeFact(change, changes.current.seenAt)} />
			{/each}
		</div>
	{/if}

	<div class="grid grid-cols-1 gap-1">
		<div
			class="dot-separated flex flex-wrap items-center gap-y-1 text-xs text-muted-foreground [&>*]:shrink-0"
		>
			<GhLink
				href={profileUrl(head.author.login, head.author.bot)}
				class="inline-flex items-center gap-1.5 font-medium text-foreground"
				><Face src={head.author.avatar} name={head.author.login} class="size-4.5" />{head.author
					.login}</GhLink
			>
			{#if external}<span class="inline-flex items-center"><Fact {...external} /></span>{/if}
			<Tip focusable={false} text={exactTime(head.createdAt)}>
				{#snippet children(props)}<span {...props}>opened {ago(head.createdAt)}</span>{/snippet}
			</Tip>
		</div>
		{#if head.pr}{@render branches(head.pr)}{/if}
	</div>

	{#if loaded}
		<PeekFields p={loaded} />
	{:else}
		<div class="flex h-6 animate-late gap-1.5" aria-hidden="true">
			<Skeleton class="h-6 w-28 rounded-full" />
			<Skeleton class="h-6 w-20 rounded-full" />
		</div>
	{/if}
</header>
