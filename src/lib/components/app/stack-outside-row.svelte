<script lang="ts">
	import type { StackPlace } from '$lib/item-facts';
	import type { StackMember } from '$lib/shared/stacks';
	import { cn } from '$lib/utils';
	import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
	import GitPullRequestDraft from '@lucide/svelte/icons/git-pull-request-draft';
	import Layers from '@lucide/svelte/icons/layers';
	import Fact from './fact.svelte';

	let {
		member,
		place,
		selected = false,
		table = false,
		onclick
	}: {
		member: StackMember;
		place: StackPlace;
		selected?: boolean;
		table?: boolean;
		onclick: () => void;
	} = $props();

	let row = $state<HTMLElement | null>(null);
	$effect(() => {
		if (selected) row?.scrollIntoView({ block: 'nearest' });
	});

	const repoName = $derived(member.repo.split('/')[1]);
	const KindIcon = $derived(member.draft ? GitPullRequestDraft : GitPullRequest);
</script>

{#snippet mark(size: string, iconSize: string)}
	<span
		class={cn(
			'flex shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40',
			size
		)}><KindIcon class={iconSize} /></span
	>
{/snippet}

<button
	bind:this={row}
	type="button"
	data-selected={selected || undefined}
	class={cn(
		'flex w-full scroll-mt-28 scroll-mb-4 list-row text-left text-muted-foreground outline-none select-none',
		table
			? 'h-9 items-center gap-2 rounded-lg px-2 text-ui pointer-coarse:h-11'
			: 'items-start gap-3 rounded-xl p-2.5 sm:px-3'
	)}
	aria-current={selected || undefined}
	{onclick}
>
	{#if table}
		{@render mark('size-5', 'size-3')}
		<span class="min-w-0 truncate font-medium">{member.title}</span>
		<span class="flex shrink-0 items-center gap-0.5 text-xs tabular-nums"
			><Layers class="size-3" />{place.position}/{place.size}</span
		>
		<span class="ml-auto hidden shrink-0 text-xs sm:inline">Not in this list</span>
	{:else}
		{@render mark('mt-0.5 size-8', 'size-3.5')}
		<span class="grid min-w-0 flex-1 gap-1">
			<span class="line-clamp-2 text-sm font-medium wrap-anywhere sm:line-clamp-1"
				>{member.title}</span
			>
			<span class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
				<span class="dot-separated flex h-5 min-w-0 items-center whitespace-nowrap">
					<span class="shrink-0">Not in this list</span>
					<span class="truncate">{repoName} <span class="tabular-nums">#{member.number}</span></span
					>
					<span class="truncate">{member.author}</span>
				</span>
				<Fact label="{place.position} of {place.size}" tone="muted" icon={Layers} />
				{#if member.draft}<Fact label="Draft" tone="muted" icon={GitPullRequestDraft} />{/if}
			</span>
		</span>
	{/if}
</button>
