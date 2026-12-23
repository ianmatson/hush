<script lang="ts">
	import * as ContextMenu from '$lib/components/ui/context-menu';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import { keysOf } from '$lib/keys.svelte';
	import type { MenuEntry } from '$lib/menu';
	import MarkIcon from './marks/mark-icon.svelte';
	import { phoneWidth } from '$lib/viewport';
	import Check from '@lucide/svelte/icons/check';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	/**
	 * The items of a right-click menu (`context`) or a "⋯" menu (`dropdown`), from one list, so
	 * both show the same choices in the same order. Put this inside a menu's Content.
	 */
	let { entries, kind }: { entries: MenuEntry[]; kind: 'context' | 'dropdown' } = $props();
	const M = $derived(kind === 'context' ? ContextMenu : DropdownMenu);

	let openedKey = $state<string | null>(null);
	const opened = $derived(
		phoneWidth.current && openedKey
			? entries.find(
					(e): e is Extract<MenuEntry, { type: 'sub' }> => e.type === 'sub' && e.key === openedKey
				)
			: undefined
	);
</script>

{#snippet list(items: MenuEntry[])}
	{#each items as e (e.key)}
		{#if e.type === 'sep'}
			<M.Separator />
		{:else if e.type === 'item'}
			<M.Item
				disabled={!!e.blocked}
				onclick={e.run}
				class={e.blocked && 'items-start py-1.5 pointer-coarse:py-3 [&>svg]:mt-0.5'}
			>
				{#if e.mark}
					<MarkIcon color={e.mark.color} icon={e.mark.icon} />
				{:else if e.icon}<e.icon />{/if}
				{#if e.blocked}
					<span class="grid gap-0.5"
						>{e.label}<span class="text-xs text-balance">{e.blocked}</span></span
					>
				{:else}{e.label}{/if}
				{#if e.checked}<Check class="ml-auto" aria-label="Current" />{/if}
				{#if e.detail}<span class="ml-auto pl-4 text-xs text-muted-foreground tabular-nums"
						>{e.detail}</span
					>
				{:else if e.command}<M.Shortcut class="pointer-coarse:hidden"
						>{keysOf(e.command)[0]}</M.Shortcut
					>{/if}
			</M.Item>
		{:else if e.type === 'sub' && phoneWidth.current}
			<M.Item closeOnSelect={false} onclick={() => (openedKey = e.key)}>
				{#if e.icon}<e.icon />{/if}{e.label}
				<ChevronRight class="ml-auto text-muted-foreground" />
			</M.Item>
		{:else}
			<M.Sub>
				<M.SubTrigger
					>{#if e.icon}<e.icon />{/if}{e.label}</M.SubTrigger
				>
				<M.SubContent class="w-60">{@render list(e.items)}</M.SubContent>
			</M.Sub>
		{/if}
	{/each}
{/snippet}

{#if opened}
	<M.Item closeOnSelect={false} onclick={() => (openedKey = null)} class="font-medium">
		<ChevronLeft />{opened.label}
	</M.Item>
	<M.Separator />
	{@render list(opened.items)}
{:else}
	{@render list(entries)}
{/if}
