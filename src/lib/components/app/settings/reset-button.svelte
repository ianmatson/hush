<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';

	let {
		changed,
		label = 'Reset',
		onreset
	}: { changed: boolean; label?: string; onreset: () => unknown } = $props();
</script>

{#if changed}
	<Button variant="ghost" size="xs" class="text-muted-foreground" onclick={onreset}
		><RotateCcw />{label}</Button
	>
{/if}
