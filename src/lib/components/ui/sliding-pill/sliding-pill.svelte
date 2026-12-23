<script lang="ts">
	import { untrack } from 'svelte';
	import { cn } from '$lib/utils.js';

	let {
		target,
		follow,
		instant = false,
		class: className
	}: {
		target: string;
		follow: unknown;
		instant?: boolean;
		class?: string;
	} = $props();

	let pill = $state<HTMLElement | null>(null);
	let shown = $state(false);

	function place(slides: boolean) {
		const chosen = pill?.parentElement?.querySelector<HTMLElement>(target);
		if (!pill || !chosen) {
			shown = false;
			return;
		}
		pill.style.transitionProperty =
			slides && shown ? 'transform, width, height, opacity' : 'opacity';
		pill.style.transform = `translate(${chosen.offsetLeft}px, ${chosen.offsetTop}px)`;
		pill.style.width = `${chosen.offsetWidth}px`;
		pill.style.height = `${chosen.offsetHeight}px`;
		shown = true;
	}

	$effect(() => {
		const container = pill?.parentElement;
		if (!container) return;
		const resizes = new ResizeObserver(() => place(false));
		const observe = () => {
			resizes.disconnect();
			resizes.observe(container);
			for (const child of container.children) if (child !== pill) resizes.observe(child);
		};
		observe();
		const children = new MutationObserver(observe);
		children.observe(container, { childList: true });
		return () => {
			resizes.disconnect();
			children.disconnect();
		};
	});

	$effect(() => {
		void follow;
		untrack(() => place(!instant));
	});
</script>

<span
	bind:this={pill}
	aria-hidden="true"
	class={cn(
		'pointer-events-none absolute top-0 left-0 duration-250 ease-out motion-reduce:duration-0',
		shown ? 'opacity-100' : 'opacity-0',
		className
	)}
></span>
