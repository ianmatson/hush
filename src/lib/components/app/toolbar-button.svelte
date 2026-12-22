<script lang="ts">
	import type { Component, Snippet } from 'svelte';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { cn } from '$lib/utils';

	let {
		icon: Icon,
		label,
		count,
		active = false,
		alwaysNamed = false,
		class: className,
		children,
		...rest
	}: Omit<ButtonProps, 'variant' | 'size' | 'children'> & {
		icon?: Component;
		label?: string | null;
		count?: number;
		active?: boolean;
		alwaysNamed?: boolean;
		children?: Snippet;
	} = $props();
</script>

<Button
	{...rest}
	variant="ghost"
	size={label ? 'sm' : 'icon-sm'}
	class={cn(
		'touch-target relative text-muted-foreground',
		active && 'bg-muted text-foreground',
		className
	)}
>
	{#if Icon}<Icon />{/if}
	{@render children?.()}
	{#if label}
		<span class={cn('max-w-56 truncate', !alwaysNamed && 'hidden sm:inline')}>{label}</span>
	{/if}
	{#if count !== undefined}<span class="tabular-nums opacity-70">{count}</span>{/if}
</Button>
