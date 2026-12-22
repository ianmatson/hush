<script lang="ts">
	import type { Snippet } from 'svelte';
	import { keysOf } from '$lib/keys.svelte';
	import X from '@lucide/svelte/icons/x';
	import Dock from './dock.svelte';
	import IconButton from './icon-button.svelte';

	let { count, onclear, children }: { count: number; onclear: () => void; children: Snippet } =
		$props();
</script>

{#if count > 0}
	<Dock transient label="Actions for selected items">
		<span class="flex gap-1 pr-1.5 pl-2 text-ui font-medium whitespace-nowrap tabular-nums">
			{count}<span class="max-sm:hidden">selected</span>
		</span>
		{@render children()}
		<hr />
		<IconButton
			icon={X}
			label="Clear selection"
			keys={keysOf('list.escape')[0]}
			onclick={onclear}
		/>
	</Dock>
{/if}
