<script lang="ts">
	import { ago } from '$lib/time';
	import { cn } from '$lib/utils';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Tip from './tip.svelte';

	let {
		updatedAt,
		updating,
		problem = null,
		onrefresh
	}: {
		updatedAt: number | null;
		updating: boolean;
		problem?: string | null;
		onrefresh: () => void;
	} = $props();

	const status = $derived(
		updatedAt === null
			? 'Loading from GitHub…'
			: updating
				? 'Updating…'
				: `Updated ${ago(updatedAt)}`
	);
	const warns = $derived(!!problem && !updating);
</script>

<Tip
	text={warns ? `The last check failed. ${problem}` : 'Refresh from GitHub'}
	command="list.refresh"
>
	{#snippet children(props)}
		<button
			{...props}
			type="button"
			class="group/refresh touch-target relative flex h-control pressable items-center gap-1.5 rounded-lg px-2 text-xs whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
			aria-label="{status}. {warns ? `The last check failed. ${problem} ` : ''}Refresh from GitHub"
			onclick={onrefresh}
		>
			{#if warns}
				<TriangleAlert class="size-3 text-signal-warn" />
			{:else}
				<RefreshCw
					class={cn(
						'size-3 opacity-70 group-hover/refresh:opacity-100',
						(updating || updatedAt === null) && 'animate-spin'
					)}
				/>
			{/if}
			{status}
		</button>
	{/snippet}
</Tip>
