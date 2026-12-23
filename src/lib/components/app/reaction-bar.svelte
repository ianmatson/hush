<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import type { ReactionState } from '$lib/reactions.svelte';
	import { REACTIONS, reactorsText } from '$lib/shared/reactions';
	import { cn } from '$lib/utils';
	import ReactionPicker from './reaction-picker.svelte';
	import Tip from './tip.svelte';

	let { reactions, class: className }: { reactions: ReactionState; class?: string } = $props();

	const me = createQuery(meQuery);
	const INFO = Object.fromEntries(REACTIONS.map((r) => [r.content, r]));
</script>

<div class={cn('flex flex-wrap items-center gap-1', className)}>
	{#each reactions.groups as g (g.content)}
		<Tip text="{INFO[g.content].label}: {reactorsText(g, me.data?.login)}">
			{#snippet children(props)}
				<button
					{...props}
					type="button"
					aria-pressed={g.mine}
					aria-disabled={!reactions.canReact}
					class={cn(
						'flex h-6 pressable items-center gap-1.5 rounded-full border px-2 text-xs tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
						g.mine
							? 'border-signal-review/40 bg-signal-review/10 text-signal-review'
							: 'border-hairline text-muted-foreground',
						reactions.canReact ? !g.mine && 'hover:bg-muted' : 'cursor-default'
					)}
					onclick={() => reactions.toggle(g.content)}
				>
					<span
						class={cn(
							'text-ui leading-none',
							reactions.justAdded === g.content && 'motion-safe:animate-hop'
						)}>{INFO[g.content].emoji}</span
					>{g.count}
				</button>
			{/snippet}
		</Tip>
	{/each}
	<ReactionPicker {reactions} />
</div>
