<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { FAST_MS, rise } from '$lib/motion';
	import { cn } from '$lib/utils';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import IconButton from './icon-button.svelte';

	const SHOW_WHEN_BELOW_PX = 400;

	let {
		scroller,
		content,
		class: className
	}: {
		scroller: HTMLElement | Window | null;
		content: HTMLElement | null;
		class?: string;
	} = $props();

	let farFromBottom = $state(false);

	function scrollBoxOf(target: HTMLElement | Window): Element {
		return target instanceof Window
			? (document.scrollingElement ?? document.documentElement)
			: target;
	}

	$effect(() => {
		const target = scroller;
		const observed = content;
		if (!target || !observed) return;
		const box = scrollBoxOf(target);
		const measure = () => {
			const belowView = box.scrollHeight - box.scrollTop - box.clientHeight;
			farFromBottom = belowView > SHOW_WHEN_BELOW_PX;
		};
		measure();
		const resizes = new ResizeObserver(measure);
		resizes.observe(observed);
		if (target instanceof HTMLElement) resizes.observe(target);
		else window.addEventListener('resize', measure);
		target.addEventListener('scroll', measure, { passive: true });
		return () => {
			resizes.disconnect();
			window.removeEventListener('resize', measure);
			target.removeEventListener('scroll', measure);
			farFromBottom = false;
		};
	});

	function scrollToBottom() {
		if (!scroller) return;
		scroller.scrollTo({
			top: scrollBoxOf(scroller).scrollHeight,
			behavior: prefersReducedMotion.current ? 'instant' : 'smooth'
		});
	}
</script>

{#if farFromBottom}
	<div class={cn('z-20', className)} transition:rise={{ y: 6, duration: FAST_MS }}>
		<IconButton
			icon={ArrowDown}
			label="Scroll to bottom"
			size="icon"
			class="rounded-full bg-popover/92 shadow-float backdrop-blur-xl hover:bg-popover dark:hover:bg-popover"
			onclick={scrollToBottom}
		/>
	</div>
{/if}
