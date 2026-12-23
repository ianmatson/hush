<script lang="ts">
	import type { ReactionState } from '$lib/reactions.svelte';
	import { REACTIONS } from '$lib/shared/reactions';
	import { cn } from '$lib/utils';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import SmilePlus from '@lucide/svelte/icons/smile-plus';
	import IconButton from './icon-button.svelte';
	import Tip from './tip.svelte';

	let { reactions }: { reactions: ReactionState } = $props();
</script>

{#if reactions.canReact}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<IconButton {...props} icon={SmilePlus} label="Add a reaction" size="icon-xs" />
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="flex w-auto min-w-0 gap-0.5 rounded-full p-1">
			{#each REACTIONS as { content, emoji, label } (content)}
				<Tip text={label}>
					{#snippet children(props)}
						<DropdownMenu.Item
							{...props}
							class={cn(
								'size-8 justify-center rounded-full p-0 text-base transition-[scale] duration-150 data-highlighted:scale-120 pointer-coarse:size-10',
								reactions.isMine(content) && 'bg-signal-review/15'
							)}
							aria-label={label}
							onSelect={() => reactions.toggle(content)}>{emoji}</DropdownMenu.Item
						>
					{/snippet}
				</Tip>
			{/each}
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/if}
