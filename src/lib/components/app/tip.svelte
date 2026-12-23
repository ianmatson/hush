<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createAttachmentKey } from 'svelte/attachments';
	import { on } from 'svelte/events';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import { focusMovedByKey, movedByHand } from '$lib/moved-by';
	import Keys from './keys.svelte';

	let {
		text,
		command,
		side,
		focusable = true,
		onlyWhenTruncated = false,
		children
	}: {
		text: string | null | undefined;
		command?: string;
		side?: 'top' | 'right' | 'bottom' | 'left';
		focusable?: boolean;
		onlyWhenTruncated?: boolean;
		children: Snippet<[Record<string, unknown>]>;
	} = $props();

	const truncationKey = createAttachmentKey();
	let trigger: HTMLElement | undefined;
	let open = $state(false);

	const isEllipsized = (el: Element) =>
		getComputedStyle(el).textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth;

	const isTruncated = (el: HTMLElement) => [el, ...el.querySelectorAll('*')].some(isEllipsized);

	const mayOpen = () => !onlyWhenTruncated || (!!trigger && isTruncated(trigger));

	function trackTrigger(el: HTMLElement) {
		trigger = el;
		const closeOnceItFits = () => {
			if (open && !isTruncated(el)) open = false;
		};
		const resizes = new ResizeObserver(closeOnceItFits);
		const observeParts = () => {
			for (const part of [el, ...el.querySelectorAll('*')]) resizes.observe(part);
		};
		const mutations = new MutationObserver(() => {
			observeParts();
			closeOnceItFits();
		});
		observeParts();
		mutations.observe(el, { subtree: true, childList: true, characterData: true });
		return () => {
			resizes.disconnect();
			mutations.disconnect();
			if (trigger === el) trigger = undefined;
		};
	}

	const closeOnKeyPress = () => on(window, 'keydown', () => (open = false), { capture: true });

	function triggerProps(props: Record<string, unknown>) {
		const openOnMove = props.onpointermove as (e: PointerEvent) => void;
		const openOnFocus = props.onfocus as (e: FocusEvent) => void;
		return {
			...props,
			onpointerenter: undefined,
			onpointermove: (e: PointerEvent) => movedByHand(e) && openOnMove(e),
			onfocus: (e: FocusEvent) => focusMovedByKey() && openOnFocus(e),
			...(!focusable && { tabindex: undefined }),
			...(onlyWhenTruncated && { [truncationKey]: trackTrigger })
		};
	}
</script>

{#if text}
	<Tooltip.Root bind:open={() => open, (next) => (open = next && mayOpen())}>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				{@render children(triggerProps(props))}
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content collisionPadding={8} {side} {@attach closeOnKeyPress}>
			{text}<Keys {command} />
		</Tooltip.Content>
	</Tooltip.Root>
{:else}
	{@render children({})}
{/if}
