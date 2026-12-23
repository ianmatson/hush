<script lang="ts">
	import { on } from 'svelte/events';
	import { cn } from '$lib/utils';

	let {
		src,
		name,
		square = false,
		class: className
	}: {
		src: string | null | undefined;
		name: string;
		square?: boolean;
		class?: string;
	} = $props();

	let brokenSrc = $state<string | null>(null);
	const showInitialOnError = (image: HTMLImageElement) =>
		on(image, 'error', () => (brokenSrc = src ?? null));
	const shape = $derived(cn('shrink-0 bg-muted', square ? 'rounded-md' : 'rounded-full'));
</script>

{#if src && src !== brokenSrc}
	<img
		{src}
		alt=""
		decoding="async"
		draggable="false"
		class={cn(shape, 'object-cover outline-1 -outline-offset-1 outline-foreground/10', className)}
		{@attach showInitialOnError}
	/>
{:else}
	<span
		aria-hidden="true"
		class={cn(
			shape,
			'[container-type:size] grid place-items-center font-medium text-muted-foreground uppercase select-none',
			className
		)}><span class="text-[50cqw] leading-none">{name.slice(0, 1)}</span></span
	>
{/if}
