<script lang="ts">
	import { cn, type WithElementRef } from '$lib/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLElement>> = $props();
</script>

<kbd
	bind:this={ref}
	data-slot="kbd"
	class={cn(
		"pointer-events-none inline-flex h-4.5 w-fit min-w-4.5 items-center justify-center rounded-[5px] bg-background px-1 font-sans text-2xs leading-none font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--hairline),inset_0_-1px_0_0_var(--hairline)] select-none in-data-[slot=tooltip-content]:bg-background/15 in-data-[slot=tooltip-content]:text-current in-data-[slot=tooltip-content]:shadow-none dark:bg-foreground/6 dark:in-data-[slot=tooltip-content]:bg-foreground/10 [&_svg:not([class*='size-'])]:size-3",
		className
	)}
	{...restProps}
>
	{@render children?.()}
</kbd>
