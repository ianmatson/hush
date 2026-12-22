<script lang="ts">
	import type { RowMark } from '$lib/marks';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import MarkIcon from './mark-icon.svelte';

	let { marks, showNames = false }: { marks: RowMark[]; showNames?: boolean } = $props();
</script>

{#each marks as m (m.key)}
	<Tooltip.Root>
		<Tooltip.Trigger
			class="flex h-5 min-w-0 shrink-0 items-center gap-1 text-xs whitespace-nowrap text-muted-foreground"
			aria-label="{m.group}: {m.name}"
		>
			<MarkIcon color={m.color} icon={m.icon} class="size-3.5" />
			{#if showNames}<span class="truncate">{m.name}</span>{/if}
		</Tooltip.Trigger>
		<Tooltip.Content>{m.group}: {m.name}</Tooltip.Content>
	</Tooltip.Root>
{/each}
