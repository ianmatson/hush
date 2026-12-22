<script lang="ts">
	import type { Snippet } from 'svelte';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';

	let { href, rel, children }: { href: string; rel?: string; children: Snippet } = $props();
</script>

<a
	class="group inline-flex items-center gap-1.5 rounded-md text-[0.9375rem] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
	{href}
	{rel}
>
	<span
		class="underline decoration-foreground/25 underline-offset-[0.3em] transition-[text-decoration-color] duration-200 group-hover:decoration-foreground"
		>{@render children()}</span
	>
	<ArrowRight
		class="size-3.5 transition-[translate] duration-200 ease-out group-hover:translate-x-0.5"
		aria-hidden="true"
	/>
</a>
