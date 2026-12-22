<script lang="ts">
	import { closedTimeOf } from '$lib/shared/closed-items';
	import type { DashItem } from '$lib/shared/types';
	import { ago, since } from '$lib/time';
	import { cn } from '$lib/utils';
	import Hourglass from '@lucide/svelte/icons/hourglass';
	import Tip from './tip.svelte';

	let { item: i, class: className }: { item: DashItem; class?: string } = $props();

	const time = $derived(
		i.state !== 'open'
			? { at: closedTimeOf(i), tip: `${i.turnReason} ${ago(closedTimeOf(i))}` }
			: i.stale
				? { at: i.waitingSince, tip: `Waiting for ${since(i.waitingSince)}` }
				: { at: i.updatedAt, tip: `Updated ${ago(i.updatedAt)}` }
	);
</script>

<Tip focusable={false} text={time.tip}>
	{#snippet children(props)}
		<span
			{...props}
			class={cn(
				'flex shrink-0 items-center justify-end gap-1 text-xs tabular-nums',
				i.stale ? 'font-medium text-signal-warn' : 'text-muted-foreground',
				className
			)}
		>
			{#if i.stale}<Hourglass class="size-3" aria-label="Waiting" />{/if}{since(time.at)}
		</span>
	{/snippet}
</Tip>
