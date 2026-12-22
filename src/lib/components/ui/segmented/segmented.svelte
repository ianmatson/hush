<script lang="ts" generics="Value extends string">
	import type { Component } from 'svelte';
	import { cn } from '$lib/utils.js';
	import { SlidingPill } from '$lib/components/ui/sliding-pill/index.js';

	let {
		options,
		value,
		label,
		size = 'default',
		grow = false,
		iconOnly = false,
		class: className,
		onchange
	}: {
		options: readonly { value: Value; label: string; icon?: Component }[];
		value: Value;
		label: string;
		size?: 'sm' | 'default';
		grow?: boolean;
		iconOnly?: boolean;
		class?: string;
		onchange: (value: Value) => void;
	} = $props();

	let group = $state<HTMLElement | null>(null);
	const focusable = $derived((options.find((o) => o.value === value) ?? options[0])?.value);

	const STEP: Record<string, number> = {
		ArrowRight: 1,
		ArrowDown: 1,
		ArrowLeft: -1,
		ArrowUp: -1
	};

	function onkeydown(e: KeyboardEvent) {
		const step = STEP[e.key];
		if (!step) return;
		e.preventDefault();
		const current = options.findIndex((o) => o.value === value);
		const next = (current + step + options.length) % options.length;
		onchange(options[next].value);
		group?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus();
	}
</script>

<div
	bind:this={group}
	role="radiogroup"
	tabindex="-1"
	aria-label={label}
	{onkeydown}
	class={cn(
		'relative isolate flex w-fit items-center rounded-lg bg-muted p-0.5 dark:bg-muted/60',
		grow && 'w-full',
		className
	)}
>
	<SlidingPill
		target="[aria-checked='true']"
		follow={value}
		class="-z-10 rounded-md bg-thumb shadow-raised"
	/>
	{#each options as option (option.value)}
		{@const on = option.value === value}
		<button
			type="button"
			role="radio"
			aria-checked={on}
			aria-label={iconOnly ? option.label : undefined}
			tabindex={option.value === focusable ? 0 : -1}
			class={cn(
				'flex min-w-0 items-center justify-center gap-1.5 rounded-md font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
				size === 'sm' ? 'h-control-sm px-2 text-xs' : 'h-control px-2.5 text-ui',
				iconOnly && (size === 'sm' ? 'w-7 px-0' : 'w-8 px-0'),
				grow && 'flex-auto',
				on && 'text-foreground'
			)}
			onclick={() => onchange(option.value)}
		>
			{#if option.icon}<option.icon class="size-3.5 shrink-0" />{/if}
			{#if !iconOnly}<span class="truncate">{option.label}</span>{/if}
		</button>
	{/each}
</div>
