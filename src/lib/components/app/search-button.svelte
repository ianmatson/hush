<script lang="ts">
	import { keysOf } from '$lib/keys.svelte';
	import Search from '@lucide/svelte/icons/search';
	import Keys from './keys.svelte';
	import Tip from './tip.svelte';

	let { onclick }: { onclick: () => void } = $props();
</script>

<Tip text="Search and commands" command="palette">
	{#snippet children(props)}
		<button
			{...props}
			type="button"
			aria-label="Search and commands ({keysOf('palette')[0] ?? ''})"
			class="touch-target relative flex h-control pressable items-center gap-2 rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-md:w-control max-md:justify-center md:mr-1 md:bg-muted/70 md:pr-1.5 md:pl-2 md:text-xs"
			{onclick}
		>
			<Search class="size-4 md:size-3.5" /><span class="hidden md:inline">Search</span>
			<Keys command="palette" class="hidden md:inline-flex" />
		</button>
	{/snippet}
</Tip>
