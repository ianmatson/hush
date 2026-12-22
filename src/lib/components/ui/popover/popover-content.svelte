<script lang="ts">
	import { Popover as PopoverPrimitive } from 'bits-ui';
	import { MENU_SURFACE } from '$lib/components/ui/menu-styles.js';
	import { cn, type WithoutChildrenOrChild } from '$lib/utils.js';
	import PopoverPortal from './popover-portal.svelte';
	import type { ComponentProps } from 'svelte';

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 4,
		collisionPadding = 8,
		align = 'center',
		portalProps,
		...restProps
	}: PopoverPrimitive.ContentProps & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof PopoverPortal>>;
	} = $props();
</script>

<PopoverPortal {...portalProps}>
	<PopoverPrimitive.Content
		bind:ref
		data-slot="popover-content"
		{sideOffset}
		{collisionPadding}
		{align}
		class={cn(
			MENU_SURFACE,
			'flex w-72 origin-(--bits-popover-content-transform-origin) flex-col gap-2.5 p-3 text-sm',
			className
		)}
		{...restProps}
	/>
</PopoverPortal>
