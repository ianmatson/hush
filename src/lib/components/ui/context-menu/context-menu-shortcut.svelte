<script lang="ts">
	import { MENU_SHORTCUT } from '$lib/components/ui/menu-styles.js';
	import { cn, type WithElementRef } from '$lib/utils.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLSpanElement>> = $props();
</script>

<span
	bind:this={ref}
	data-slot="context-menu-shortcut"
	class={cn(MENU_SHORTCUT, 'group-focus/context-menu-item:text-accent-foreground', className)}
	{...restProps}
>
	{@render children?.()}
</span>
