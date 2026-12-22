<script lang="ts">
	import { onDestroy, type Component } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import { cn } from '$lib/utils';

	let {
		label,
		question,
		icon: Icon,
		size = 'sm',
		disabled = false,
		onconfirm
	}: {
		label: string;
		question: string;
		icon?: Component;
		size?: 'xs' | 'sm';
		disabled?: boolean;
		onconfirm: () => unknown;
	} = $props();

	const ANSWER_WITHIN_MS = 4000;
	let asking = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(timer));

	function stopAsking() {
		clearTimeout(timer);
		asking = false;
	}

	function press() {
		if (asking) {
			stopAsking();
			return onconfirm();
		}
		asking = true;
		timer = setTimeout(stopAsking, ANSWER_WITHIN_MS);
	}
</script>

<Button
	variant={asking ? 'destructive' : 'ghost'}
	size={asking || !Icon ? size : `icon-${size}`}
	class={cn('touch-target relative', !asking && 'text-muted-foreground')}
	aria-label={asking ? question : label}
	{disabled}
	onclick={press}
	onblur={stopAsking}
>
	{#if asking}{question}{:else if Icon}<Icon />{:else}{label}{/if}
</Button>
