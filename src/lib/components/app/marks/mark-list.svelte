<script lang="ts">
	import type { RowMark } from '$lib/marks';
	import Tip from '../tip.svelte';
	import MarkIcon from './mark-icon.svelte';

	let { marks, showNames = false }: { marks: RowMark[]; showNames?: boolean } = $props();
</script>

{#each marks as m (m.key)}
	<Tip focusable={false} text="{m.group}: {m.name}">
		{#snippet children(props)}
			<span
				{...props}
				class="flex h-5 min-w-0 shrink-0 items-center gap-1 text-xs whitespace-nowrap text-muted-foreground"
			>
				<MarkIcon color={m.color} icon={m.icon} class="size-3.5" />
				<span class={showNames ? 'truncate' : 'sr-only'}>{m.name}</span>
			</span>
		{/snippet}
	</Tip>
{/each}
