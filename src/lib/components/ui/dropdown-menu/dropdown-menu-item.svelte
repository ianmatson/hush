<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from 'bits-ui';
	import {
		MENU_ITEM,
		MENU_ITEM_DESTRUCTIVE,
		MENU_ITEM_FOCUS
	} from '$lib/components/ui/menu-styles.js';
	import { cn } from '$lib/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		inset,
		variant = 'default',
		...restProps
	}: DropdownMenuPrimitive.ItemProps & {
		inset?: boolean;
		variant?: 'default' | 'destructive';
	} = $props();
</script>

<DropdownMenuPrimitive.Item
	bind:ref
	data-slot="dropdown-menu-item"
	data-inset={inset}
	data-variant={variant}
	class={cn(
		'group/dropdown-menu-item data-inset:pl-8',
		MENU_ITEM,
		MENU_ITEM_FOCUS,
		MENU_ITEM_DESTRUCTIVE,
		className
	)}
	{...restProps}
/>
