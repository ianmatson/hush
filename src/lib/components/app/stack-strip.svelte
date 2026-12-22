<script lang="ts">
	import { tick } from 'svelte';
	import { keysOf } from '$lib/keys.svelte';
	import {
		STACK_ROWS_BEFORE_COLLAPSE,
		collapsedStackWindow,
		type Stack,
		type StackMember
	} from '$lib/shared/stacks';
	import { cn } from '$lib/utils';
	import { ciBadge } from '$lib/ci-badge';
	import { itemHoverZone } from '$lib/item-hover.svelte';
	import { reasonTone } from '$lib/item-state';
	import { TONE_TEXT, type Tone } from '$lib/tones';
	import Layers from '@lucide/svelte/icons/layers';
	import Keys from './keys.svelte';

	let {
		stack,
		currentKey,
		outsideLabel = 'not in this list',
		class: className = 'border-b border-hairline',
		onpick
	}: {
		stack: Stack;
		currentKey: string;
		outsideLabel?: string;
		class?: string;
		onpick: (m: StackMember) => void;
	} = $props();

	const membersTopFirst = $derived([...stack.membersBottomFirst].reverse());
	const size = $derived(stack.membersBottomFirst.length);
	const positionOf = (m: StackMember) => stack.membersBottomFirst.indexOf(m) + 1;

	let showAll = $state(false);
	let toggle = $state<HTMLButtonElement>();
	async function showHiddenRows() {
		showAll = true;
		await tick();
		toggle?.focus();
	}
	const collapsible = $derived(size > STACK_ROWS_BEFORE_COLLAPSE);
	const shownRange = $derived(
		collapsible && !showAll
			? collapsedStackWindow(
					size,
					membersTopFirst.findIndex((m) => m.key === currentKey)
				)
			: { start: 0, end: size, hiddenAbove: 0, hiddenBelow: 0 }
	);
	const shownMembers = $derived(membersTopFirst.slice(shownRange.start, shownRange.end));

	const NODE: Partial<Record<Tone, string>> = {
		strong: 'border-primary bg-primary',
		new: 'border-signal-review bg-signal-review'
	};
	const nodeOf = (m: StackMember) =>
		m.itemInList
			? (NODE[reasonTone(m.itemInList)] ?? 'border-muted-foreground/50 bg-(--row-bg)')
			: 'border-dashed border-muted-foreground/50 bg-(--row-bg)';
	const isTop = (m: StackMember) => positionOf(m) === size;
	const isBottom = (m: StackMember) => positionOf(m) === 1;
</script>

{#snippet hiddenRows(count: number, where: string)}
	{#if count}
		<button
			type="button"
			class="relative flex h-6 w-full items-center rounded-lg pl-8 text-left text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
			onclick={showHiddenRows}
		>
			<span
				class="absolute inset-y-0 left-3.5 border-l border-dotted border-muted-foreground/50"
				aria-hidden="true"
			></span>
			{count} more {where}
		</button>
	{/if}
{/snippet}

<section class={cn('p-2', className)} aria-label="Stack">
	<div class="flex h-6 items-center gap-1.5 px-2 text-xs text-muted-foreground">
		<Layers class="size-3.5" />
		<span class="font-medium">Stack of {size}</span>
		{#if collapsible}
			<button
				bind:this={toggle}
				type="button"
				class="ml-1 underline-offset-2 hover:text-foreground hover:underline"
				aria-expanded={showAll}
				onclick={() => (showAll = !showAll)}>{showAll ? 'Show fewer' : 'Show all'}</button
			>
		{/if}
		<span class="ml-auto flex items-center gap-0.5 pointer-coarse:hidden">
			<Keys text={keysOf('dash.stackUp')[0]} /><Keys text={keysOf('dash.stackDown')[0]} />
		</span>
	</div>
	{@render hiddenRows(shownRange.hiddenAbove, 'above')}
	<ol class="grid grid-cols-1">
		{#each shownMembers as m (m.key)}
			{@const current = m.key === currentKey}
			{@const ci = ciBadge(m.itemInList?.ci)}
			{@const itemInList = m.itemInList}
			<li>
				<button
					type="button"
					{@attach itemInList ? itemHoverZone(() => ({ item: itemInList, marks: [] })) : undefined}
					data-selected={current || undefined}
					class={cn(
						'relative flex h-7 w-full items-center gap-2.5 rounded-lg list-row pr-2 pl-2.5 text-left text-xs text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:h-10',
						current && 'font-medium text-foreground'
					)}
					aria-current={current || undefined}
					aria-label="{positionOf(m)} of {size}: {m.title}"
					onclick={() => onpick(m)}
				>
					<span
						class={cn(
							'absolute left-3.5 w-px -translate-x-1/2 bg-muted-foreground/30',
							isTop(m) ? 'top-1/2' : 'top-0',
							isBottom(m) ? 'bottom-1/2' : 'bottom-0'
						)}
						aria-hidden="true"
					></span>
					<span
						class={cn(
							'relative size-2 shrink-0 rounded-full border ring-2 ring-(--row-bg)',
							nodeOf(m)
						)}
						aria-hidden="true"
					></span>
					<span class="min-w-0 flex-1 truncate">{m.title}</span>
					{#if !m.itemInList}
						<span class="shrink-0 font-normal">{outsideLabel}</span>
					{:else if m.draft}
						<span class="shrink-0 font-normal">Draft</span>
					{/if}
					<span class="shrink-0 font-normal tabular-nums">#{m.number}</span>
					{#if ci}<ci.icon
							class={cn('size-3.5 shrink-0', TONE_TEXT[ci.tone])}
							aria-label={ci.label}
						/>{/if}
				</button>
			</li>
		{/each}
	</ol>
	{@render hiddenRows(shownRange.hiddenBelow, 'below')}
</section>
