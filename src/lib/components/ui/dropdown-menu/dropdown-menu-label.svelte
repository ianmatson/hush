<script lang="ts">
	import { MENU_LABEL } from '$lib/components/ui/menu-styles.js';
	import { cn, type WithElementRef } from '$lib/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		inset,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		inset?: boolean;
	} = $props();
</script>

<div
	bind:this={ref}
	data-slot="dropdown-menu-label"
	data-inset={inset}
	class={cn(MENU_LABEL, 'data-inset:pl-8', className)}
	{...restProps}
>
	{@render children?.()}
</div>
