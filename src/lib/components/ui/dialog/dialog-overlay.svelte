<script lang="ts">
	import { Dialog as DialogPrimitive } from 'bits-ui';
	import { cn } from '$lib/utils.js';

	let {
		ref = $bindable(null),
		class: className,
		instant = false,
		...restProps
	}: DialogPrimitive.OverlayProps & { instant?: boolean } = $props();
</script>

<DialogPrimitive.Overlay
	bind:ref
	data-slot="dialog-overlay"
	class={cn(
		'fixed inset-0 isolate z-50 bg-black/25 dark:bg-black/55',
		!instant && 'motion-overlay',
		className
	)}
	{...restProps}
/>
