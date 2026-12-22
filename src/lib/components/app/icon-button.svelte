<script lang="ts">
	import type { Component } from 'svelte';
	import { mergeProps } from 'bits-ui';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { cn } from '$lib/utils';
	import Tip from './tip.svelte';

	let {
		ref = $bindable(null),
		icon: Icon,
		label,
		tip = label,
		command,
		side,
		size = 'icon-sm',
		class: className,
		...rest
	}: Omit<ButtonProps, 'children'> & {
		icon: Component;
		label: string;
		tip?: string;
		command?: string;
		side?: 'top' | 'right' | 'bottom' | 'left';
	} = $props();
</script>

<Tip text={tip} {command} {side}>
	{#snippet children(props)}
		<Button
			bind:ref
			variant="ghost"
			{size}
			aria-label={label}
			{...mergeProps(rest, props)}
			class={cn('touch-target relative text-muted-foreground', className)}><Icon /></Button
		>
	{/snippet}
</Tip>
