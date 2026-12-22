<script lang="ts" module>
	export interface ViewTab {
		id: string;
		label: string;
		badge: number;
		href?: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fitItems } from '$lib/fit';
	import { cn } from '$lib/utils';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import { SlidingPill } from '$lib/components/ui/sliding-pill';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import NewDot from './new-dot.svelte';

	let {
		tabs,
		current,
		onpick,
		children
	}: {
		tabs: ViewTab[];
		current: string | undefined;
		onpick: (id: string) => void;
		children: Snippet;
	} = $props();

	const GAP = 2;
	const MAX_BADGE = 99;
	const TAB_CLASS =
		'pressable touch-target relative flex h-control shrink-0 items-center rounded-lg px-2.5 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';
	const MORE_CLASS = `${TAB_CLASS} gap-1`;

	let room = $state(0);
	let widths = $state<Record<string, number>>({});
	let moreWidth = $state(0);
	let buttonWidth = $state(0);
	const measured = $derived(room > 0 && tabs.every((tab) => widths[tab.id]));
	const fitting = $derived(
		measured
			? fitItems(
					tabs.map((tab) => widths[tab.id]),
					room,
					{
						gap: GAP,
						moreWidth,
						reserved: buttonWidth,
						keep: tabs.findIndex((tab) => tab.id === current)
					}
				)
			: tabs.map((_, k) => k)
	);
	const overflow = $derived(tabs.filter((_, k) => !fitting.includes(k)));

	const badgeText = (n: number) => (n > MAX_BADGE ? `${MAX_BADGE}+` : String(n));
	const nameOf = (tab: ViewTab) => (tab.badge ? `${tab.label}, ${tab.badge} unread` : tab.label);

	let pointerLast = $state(false);
</script>

{#snippet badge(n: number, extra = '')}
	{#if n}
		<span
			aria-hidden="true"
			class={cn(
				'min-w-4 rounded-full bg-signal-review/12 px-1 text-center text-2xs leading-4 font-medium text-signal-review tabular-nums dark:bg-signal-review/20',
				extra
			)}>{badgeText(n)}</span
		>
	{/if}
{/snippet}

{#snippet face(tab: ViewTab)}
	<span class="truncate">{tab.label}</span>
	{@render badge(tab.badge, 'shrink-0')}
{/snippet}

{#snippet moreLabel(waiting: boolean)}
	<span class="hidden sm:inline">More</span>
	{#if waiting}<NewDot />{/if}
	<ChevronDown class="size-3.5" />
{/snippet}

<svelte:window
	onkeydowncapture={() => (pointerLast = false)}
	onpointerdowncapture={() => (pointerLast = true)}
/>

<div class="relative min-w-0 flex-1" bind:clientWidth={room}>
	<div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
		<div class="invisible absolute top-0 left-0 flex w-max gap-0.5 text-sm">
			{#each tabs as tab (tab.id)}
				<span class={cn(TAB_CLASS, 'max-w-48 gap-1.5')} bind:offsetWidth={widths[tab.id]}
					>{@render face(tab)}</span
				>
			{/each}
			<span class={MORE_CLASS} bind:offsetWidth={moreWidth}>{@render moreLabel(true)}</span>
			<span class="w-control" bind:offsetWidth={buttonWidth}></span>
		</div>
	</div>
	<nav
		class={cn(
			'relative isolate flex min-w-0 items-center gap-0.5 text-sm',
			!measured && 'overflow-hidden'
		)}
		aria-label="Views"
	>
		<SlidingPill
			target="[aria-current='page']"
			follow={current}
			instant={!pointerLast}
			class="-z-10 rounded-lg bg-muted"
		/>
		{#each tabs as tab, k (tab.id)}
			{#if fitting.includes(k)}
				<svelte:element
					this={tab.href ? 'a' : 'button'}
					href={tab.href}
					type={tab.href ? undefined : 'button'}
					role={tab.href ? 'link' : 'button'}
					aria-label={nameOf(tab)}
					aria-current={tab.id === current ? 'page' : undefined}
					class={cn(
						TAB_CLASS,
						'max-w-48 gap-1.5',
						tab.id === current && 'min-w-0 shrink text-foreground'
					)}
					onclick={() => tab.href || onpick(tab.id)}>{@render face(tab)}</svelte:element
				>
			{/if}
		{/each}
		{#if overflow.length}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger class={MORE_CLASS} aria-label="More views">
					{@render moreLabel(overflow.some((tab) => tab.badge))}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start" class="min-w-48">
					{#each overflow as tab (tab.id)}
						<DropdownMenu.Item
							onclick={() => onpick(tab.id)}
							class="gap-2"
							aria-label={nameOf(tab)}
						>
							{tab.label}{@render badge(tab.badge, 'ml-auto')}
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
		{@render children()}
	</nav>
</div>
