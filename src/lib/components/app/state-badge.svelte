<script lang="ts">
	import { STATE, shownStateOf, stateIcon, type StateFacts } from '$lib/item-state';
	import { TONE_FILL } from '$lib/tones';
	import { cn } from '$lib/utils';

	let { item, class: className }: { item: StateFacts; class?: string } = $props();

	const shown = $derived(STATE[shownStateOf(item)]);
	const Icon = $derived(stateIcon(item));
</script>

<span
	class={cn(
		'inline-flex h-5.5 shrink-0 items-center gap-1 rounded-full pr-2 pl-1.5 text-xs font-medium',
		TONE_FILL[shown.tone],
		className
	)}><Icon class="size-3.5" />{shown.label}</span
>
