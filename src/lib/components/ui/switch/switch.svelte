<script lang="ts">
	import { Switch as SwitchPrimitive } from 'bits-ui';
	import { cn, type WithoutChildrenOrChild } from '$lib/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		checked = $bindable(false),
		size = 'default',
		...restProps
	}: WithoutChildrenOrChild<SwitchPrimitive.RootProps> & {
		size?: 'sm' | 'default';
	} = $props();
</script>

<SwitchPrimitive.Root
	bind:ref
	bind:checked
	data-slot="switch"
	data-size={size}
	class={cn(
		'peer group/switch relative inline-flex shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 outline-none after:absolute after:-inset-x-3 after:-inset-y-2.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-1 focus-visible:ring-offset-background aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[size=default]:h-5 data-[size=default]:w-8.5 data-[size=sm]:h-4 data-[size=sm]:w-6.5 data-checked:bg-primary data-unchecked:bg-foreground/16 dark:data-unchecked:bg-foreground/20 data-disabled:cursor-not-allowed data-disabled:opacity-50',
		className
	)}
	{...restProps}
>
	<SwitchPrimitive.Thumb
		data-slot="switch-thumb"
		class="pointer-events-none block rounded-full bg-background shadow-[0_1px_2px_0_rgb(0_0_0/0.2)] transition-[translate,width] duration-200 ease-out group-data-[size=default]/switch:h-4 group-data-[size=default]/switch:w-4 group-data-[size=default]/switch:group-active/switch:w-4.5 group-data-[size=sm]/switch:size-3 motion-reduce:transition-none group-data-[size=default]/switch:data-checked:translate-x-3.5 group-data-[size=default]/switch:group-active/switch:data-checked:translate-x-3 group-data-[size=sm]/switch:data-checked:translate-x-2.5 dark:data-checked:bg-primary-foreground dark:data-unchecked:bg-foreground"
	/>
</SwitchPrimitive.Root>
