<script lang="ts">
	import { Tooltip as TooltipPrimitive } from 'bits-ui';
	import { cn } from '$lib/utils.js';
	import type { WithoutChildrenOrChild } from '$lib/utils.js';
	import TooltipPortal from './tooltip-portal.svelte';
	import type { ComponentProps } from 'svelte';

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 6,
		side = 'top',
		portalProps,
		...restProps
	}: TooltipPrimitive.ContentProps & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof TooltipPortal>>;
	} = $props();
</script>

<TooltipPortal {...portalProps}>
	<TooltipPrimitive.Content
		bind:ref
		data-slot="tooltip-content"
		{sideOffset}
		{side}
		class={cn(
			'z-50 inline-flex w-fit max-w-xs origin-(--bits-tooltip-content-transform-origin) motion-pop items-center gap-1.5 rounded-lg bg-foreground px-2 py-1 text-xs text-pretty text-background shadow-float has-data-[slot=kbd]:pr-1 data-[state=instant-open]:transition-none dark:bg-accent dark:text-accent-foreground',
			className
		)}
		{...restProps}
	/>
</TooltipPortal>
