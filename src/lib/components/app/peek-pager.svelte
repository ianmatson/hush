<script lang="ts">
	import type { PeekPage, PlaceInList } from '$lib/peek.svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import IconButton from './icon-button.svelte';

	let { place, move }: { place: PlaceInList; move: PeekPage['move'] } = $props();
</script>

<IconButton
	icon={ChevronUp}
	label="Previous"
	command="list.prev"
	disabled={place.position <= 1}
	onclick={() => move(-1)}
/>
<IconButton
	icon={ChevronDown}
	label="Next"
	command="list.next"
	disabled={place.position >= place.size}
	onclick={() => move(1)}
/>
<span class="ml-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
	>{place.position} of {place.size}</span
>
