<script lang="ts">
	import { ago } from '$lib/time';
	import { cn } from '$lib/utils';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { keysOf } from '$lib/keys.svelte';
	import Tip from './tip.svelte';

	let {
		updatedAt,
		updating,
		onrefresh
	}: { updatedAt: number | null; updating: boolean; onrefresh: () => void } = $props();

	const status = $derived(
		updatedAt === null
			? 'Loading from GitHub…'
			: updating
				? 'Updating…'
				: `Updated ${ago(updatedAt)}`
	);
</script>

<Tip text="Refresh from GitHub" keys={keysOf('list.refresh')[0]}>
	{#snippet children(props)}
		<button
			{...props}
			type="button"
			class="group/refresh touch-target relative flex h-7 pressable items-center gap-1.5 rounded-lg px-2 text-xs whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
			aria-label="{status}. Refresh from GitHub"
			onclick={onrefresh}
		>
			<RefreshCw
				class={cn(
					'size-3 opacity-70 group-hover/refresh:opacity-100',
					(updating || updatedAt === null) && 'animate-spin'
				)}
			/>
			{status}
		</button>
	{/snippet}
</Tip>
