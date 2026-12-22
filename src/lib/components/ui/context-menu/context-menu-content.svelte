<script lang="ts">
	import { ContextMenu as ContextMenuPrimitive } from 'bits-ui';
	import { MENU_SURFACE } from '$lib/components/ui/menu-styles.js';
	import { cn } from '$lib/utils.js';
	import type { WithoutChildrenOrChild } from '$lib/utils.js';
	import ContextMenuPortal from './context-menu-portal.svelte';
	import type { ComponentProps } from 'svelte';

	let {
		ref = $bindable(null),
		portalProps,
		class: className,
		...restProps
	}: ContextMenuPrimitive.ContentProps & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof ContextMenuPortal>>;
	} = $props();
</script>

<ContextMenuPortal {...portalProps}>
	<ContextMenuPrimitive.Content
		bind:ref
		data-slot="context-menu-content"
		class={cn(
			MENU_SURFACE,
			'max-h-(--bits-context-menu-content-available-height) min-w-44 origin-(--bits-context-menu-content-transform-origin) overflow-x-hidden overflow-y-auto',
			className
		)}
		{...restProps}
	/>
</ContextMenuPortal>
