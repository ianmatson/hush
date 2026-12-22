<script lang="ts" module>
	import { cn, type WithElementRef } from '$lib/utils.js';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	const BASE =
		'pressable touch-target relative inline-flex shrink-0 items-center justify-center border border-transparent bg-clip-padding font-medium whitespace-nowrap outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0';

	const VARIANT = {
		default:
			'bg-primary text-primary-foreground shadow-[0_1px_2px_0_rgb(0_0_0/0.1),inset_0_1px_0_0_rgb(255_255_255/0.12)] hover:bg-primary/85',
		outline:
			'border-border bg-background shadow-[0_1px_1px_0_rgb(0_0_0/0.04)] hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50',
		ghost:
			'hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50',
		destructive:
			'bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40'
	};

	const SIZE = {
		default: "h-control-lg gap-1.5 rounded-lg px-2.5 text-sm [&_svg:not([class*='size-'])]:size-4",
		sm: "h-control gap-1 rounded-md px-2.5 text-ui [&_svg:not([class*='size-'])]:size-3.5",
		xs: "h-control-sm gap-1 rounded-md px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
		icon: "size-control-lg rounded-lg [&_svg:not([class*='size-'])]:size-4",
		'icon-sm': "size-control rounded-md [&_svg:not([class*='size-'])]:size-4",
		'icon-xs': "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3"
	};

	export type ButtonVariant = keyof typeof VARIANT;
	export type ButtonSize = keyof typeof SIZE;

	export const buttonClass = (variant: ButtonVariant, size: ButtonSize) =>
		cn(BASE, VARIANT[variant], SIZE[size]);

	export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
		WithElementRef<HTMLAnchorAttributes> & {
			variant?: ButtonVariant;
			size?: ButtonSize;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = 'default',
		size = 'default',
		ref = $bindable(null),
		href = undefined,
		type = 'button',
		disabled,
		children,
		...restProps
	}: ButtonProps = $props();
</script>

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonClass(variant, size), className)}
		href={disabled ? undefined : href}
		aria-disabled={disabled}
		role={disabled ? 'link' : undefined}
		tabindex={disabled ? -1 : undefined}
		{...restProps}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		class={cn(buttonClass(variant, size), className)}
		{type}
		{disabled}
		{...restProps}
	>
		{@render children?.()}
	</button>
{/if}
