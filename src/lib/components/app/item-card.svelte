<script lang="ts">
	import { itemFacts } from '$lib/item-facts';
	import { STATE, shownStateOf } from '$lib/item-state';
	import type { RowMark } from '$lib/marks';
	import { closedTimeOf } from '$lib/shared/closed-items';
	import type { DashItem } from '$lib/shared/types';
	import { ago, since } from '$lib/time';
	import { reasonTone } from '$lib/tones';
	import * as Avatar from '$lib/components/ui/avatar';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Fact from './fact.svelte';
	import GhLabel from './gh-label.svelte';
	import MarkIcon from './marks/mark-icon.svelte';
	import StateBadge from './state-badge.svelte';

	let { item: i, marks }: { item: DashItem; marks: RowMark[] } = $props();

	const BLANK_LINES = /\n\s*\n/g;
	const description = $derived(i.body.replace(BLANK_LINES, '\n').trim());
	const lastChange = $derived(
		i.state === 'open'
			? `Updated ${ago(i.updatedAt)}`
			: `${STATE[shownStateOf(i)].label} ${ago(closedTimeOf(i))}`
	);
	const people = $derived(
		[
			{ label: 'Assignees', logins: i.assignees },
			{ label: 'Reviewers', logins: i.reviewRequests }
		].filter((p) => p.logins.length)
	);
</script>

<div class="grid gap-3 p-1.5 text-xs text-muted-foreground">
	<div class="flex min-w-0 items-center gap-2">
		<StateBadge item={i} />
		<span class="min-w-0 truncate">{i.repo} <span class="tabular-nums">#{i.number}</span></span>
		<span class="ml-auto shrink-0">{lastChange}</span>
	</div>

	<p class="text-[0.9375rem] leading-snug font-semibold text-pretty wrap-anywhere text-foreground">
		{i.title}
	</p>

	<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
		<Fact label={i.turnReason} tone={reasonTone(i)} filled />
		{#if i.stale}
			<Fact label="Waiting {since(i.waitingSince)}" tone="warn" icon={Hourglass} />
		{/if}
		{#each itemFacts(i) as fact (fact.part + fact.label)}<Fact {...fact} tip={undefined} />{/each}
	</div>

	{#if description}
		<p class="line-clamp-6 leading-relaxed wrap-anywhere whitespace-pre-line">{description}</p>
	{:else}
		<p class="italic">No description.</p>
	{/if}

	{#if i.labels.length || marks.length}
		<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
			{#each marks as m (m.key)}
				<span class="flex max-w-full items-center gap-1">
					<MarkIcon color={m.color} icon={m.icon} class="size-3.5" />
					<span class="truncate">{m.group}: {m.name}</span>
				</span>
			{/each}
			{#each i.labels as label (label.name)}<GhLabel {label} />{/each}
		</div>
	{/if}

	<div class="grid gap-1 border-t border-hairline pt-3">
		<div class="flex min-w-0 items-center gap-1.5">
			<Avatar.Root class="size-4">
				<Avatar.Image src={i.authorAvatar} alt="" />
				<Avatar.Fallback class="text-[0.45rem]"
					>{i.author.slice(0, 2).toUpperCase()}</Avatar.Fallback
				>
			</Avatar.Root>
			<span class="min-w-0 truncate"
				><span class="text-foreground">{i.author}</span> opened {ago(i.createdAt)}</span
			>
			<span class="ml-auto flex shrink-0 items-center gap-2.5 tabular-nums">
				{#if i.kind === 'pr'}
					<span
						><span class="text-signal-merge">+{i.additions}</span>
						<span class="text-signal-fail">−{i.deletions}</span></span
					>
				{/if}
				{#if i.comments}
					<span class="flex items-center gap-1"><MessageSquare class="size-3" />{i.comments}</span>
				{/if}
			</span>
		</div>
		{#each people as p (p.label)}
			<p class="truncate">
				{p.label}: <span class="text-foreground">{p.logins.join(', ')}</span>
			</p>
		{/each}
	</div>
</div>
