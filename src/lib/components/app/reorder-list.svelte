<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type Grip = Snippet<[string?]>;
</script>

<script lang="ts" generics="T">
	import { flip } from 'svelte/animate';
	import { ListDrag } from '$lib/drag.svelte';
	import { moveItem } from '$lib/draft-edits';
	import { BASE_MS, easeOut, fold, unlessCalm } from '$lib/motion';
	import { cn } from '$lib/utils';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';

	let {
		items,
		key,
		label,
		row,
		ghost,
		class: className,
		onchange
	}: {
		items: T[];
		key: (item: T) => string;
		label: string;
		row: Snippet<[T, number, Grip]>;
		ghost: Snippet<[T]>;
		class?: string;
		onchange: (items: T[]) => void;
	} = $props();

	const PLACEHOLDER = '__placeholder';
	const LIFTED_SCALE = 0.015;
	const AT_ONCE = { duration: 0 };

	const drag = new ListDrag((id, index) => {
		const from = items.findIndex((item) => key(item) === id);
		onchange(moveItem(items, from, index - from));
	});
	$effect(() => () => drag.dispose());

	const lifted = $derived(items.find((item) => key(item) === drag.id));
	const slots = $derived.by(() => {
		const list: { id: string; item: T | null }[] = items
			.filter((item) => item !== lifted)
			.map((item) => ({ id: key(item), item }));
		if (drag.active) list.splice(drag.index, 0, { id: PLACEHOLDER, item: null });
		return list;
	});

	function enter(node: Element, { item }: { item: T | null }) {
		const inPlace = item ? drag.active || drag.settling : drag.fresh;
		return inPlace ? AT_ONCE : fold(node);
	}

	function leave(node: Element, { item }: { item: T | null }) {
		const inPlace = drag.settling || (item !== null && drag.active);
		return inPlace ? AT_ONCE : fold(node);
	}

	const STEP: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };

	function moveWithKeys(e: KeyboardEvent, index: number) {
		const step = STEP[e.key];
		if (!step) return;
		e.preventDefault();
		if (!items[index + step]) return;
		const handle = e.currentTarget as HTMLElement;
		onchange(moveItem(items, index, step));
		requestAnimationFrame(() => handle.focus());
	}
</script>

<ul class={cn('relative', className)} aria-label={label}>
	{#each slots as slot (slot.id)}
		<li
			animate:flip={{ duration: unlessCalm(BASE_MS), easing: easeOut }}
			in:enter={slot}
			out:leave={slot}
			data-drag-id={slot.item ? slot.id : undefined}
			data-drag-placeholder={!slot.item || undefined}
			style:height={slot.item ? undefined : `${drag.gap}px`}
			class={slot.item ? 'drag-row intent-scope relative' : 'bg-foreground/4'}
			onpointerdown={(e) => slot.item && drag.pointerdown(e, slot.id, e.currentTarget)}
		>
			{#if slot.item}
				{@const index = items.indexOf(slot.item)}
				{#snippet grip(gripClass = '')}
					<button
						type="button"
						data-drag-handle
						class={cn(
							'flex h-7 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing',
							gripClass
						)}
						aria-label="Move: drag, or press ↑ ↓"
						onkeydown={(e) => moveWithKeys(e, index)}><GripVertical class="size-3.5" /></button
					>
				{/snippet}
				{@render row(slot.item, index, grip)}
			{/if}
		</li>
	{/each}
</ul>

{#if drag.active && lifted}
	{@const lift = drag.lift.current}
	<div
		class="pointer-events-none fixed top-0 left-0 z-50 rounded-lg bg-popover text-popover-foreground shadow-float will-change-transform"
		style:width="{drag.width}px"
		style:transform-origin="{drag.grab.x}px {drag.grab.y}px"
		style:transform="translate3d({drag.pos.current.x}px, {drag.pos.current.y}px, 0) scale({1 +
			LIFTED_SCALE * lift})"
	>
		{@render ghost(lifted)}
	</div>
{/if}
