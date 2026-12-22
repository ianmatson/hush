<script lang="ts">
	import { cn } from '$lib/utils';

	let {
		label,
		onFace = false,
		class: className
	}: { label?: string; onFace?: boolean; class?: string } = $props();
</script>

<span
	class={cn(
		'size-1.5 shrink-0 rounded-full bg-signal-review',
		onFace && 'absolute -top-px -right-px size-2.5 ring-2 ring-(--row-bg)',
		className
	)}
	role={label ? 'img' : undefined}
	aria-label={label}
></span>
