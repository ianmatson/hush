<script lang="ts">
	import type { MenuEntry } from '$lib/menu';
	import { rowMenu } from '$lib/row-menus.svelte';
	import { cn } from '$lib/utils';
	import { Button } from '$lib/components/ui/button';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import AppMenu from './app-menu.svelte';

	let { entries, class: className }: { entries: () => MenuEntry[]; class?: string } = $props();

	const menu = rowMenu();
</script>

<DropdownMenu.Root bind:open={menu.open}>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="ghost"
				size="icon-xs"
				aria-label="Actions"
				class={cn('touch-target relative text-muted-foreground', className)}
				onclick={(e: MouseEvent) => e.stopPropagation()}><Ellipsis /></Button
			>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="w-60">
		<AppMenu entries={entries()} kind="dropdown" />
	</DropdownMenu.Content>
</DropdownMenu.Root>
