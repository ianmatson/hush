<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import * as Popover from '$lib/components/ui/popover';
	import IconGrid from './icon-grid.svelte';
	import MarkIcon from './mark-icon.svelte';

	let { icon, color, label, onpick, oncolor }: ComponentProps<typeof IconGrid> = $props();

	let open = $state(false);
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		class="flex size-8 shrink-0 pressable items-center justify-center rounded-lg bg-foreground/5 outline-none hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring/50"
		aria-label="{label}: icon and color"
	>
		<MarkIcon {color} {icon} class="size-4" />
	</Popover.Trigger>
	<Popover.Content align="start" class="w-80 gap-0 p-0">
		<IconGrid
			{icon}
			{color}
			{label}
			{oncolor}
			onpick={(next) => {
				open = false;
				onpick(next);
			}}
		/>
	</Popover.Content>
</Popover.Root>
