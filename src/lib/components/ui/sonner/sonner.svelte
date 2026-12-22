<script lang="ts">
	import { mode } from 'mode-watcher';
	import { Toaster as Sonner, type ToasterProps as SonnerProps } from 'svelte-sonner';
	import Loader2Icon from '@lucide/svelte/icons/loader-2';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import InfoIcon from '@lucide/svelte/icons/info';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';

	let { ...restProps }: SonnerProps = $props();

	const TOAST =
		'pointer-events-auto gap-2.5! rounded-xl! border-0! px-3.5! py-3! font-sans! text-ui! shadow-float! [&_[data-icon]]:m-0!';
	const BUTTON =
		'h-control! rounded-md! px-2.5! text-xs! font-medium! transition-[background-color,scale]! active:scale-97';
</script>

<Sonner
	theme={mode.current}
	class="toaster group"
	style="--normal-bg: var(--color-popover); --normal-text: var(--color-popover-foreground); --normal-border: transparent;"
	toastOptions={{
		classes: {
			toast: TOAST,
			title: 'font-medium!',
			description: 'text-xs! text-pretty! text-muted-foreground!',
			actionButton: `${BUTTON} bg-primary! text-primary-foreground! hover:bg-primary/85!`,
			cancelButton: `${BUTTON} bg-muted! text-foreground!`
		}
	}}
	{...restProps}
>
	{#snippet loadingIcon()}
		<Loader2Icon class="size-4 animate-spin text-muted-foreground" />
	{/snippet}
	{#snippet successIcon()}
		<CircleCheckIcon class="size-4 text-signal-merge" />
	{/snippet}
	{#snippet errorIcon()}
		<CircleAlertIcon class="size-4 text-destructive" />
	{/snippet}
	{#snippet infoIcon()}
		<InfoIcon class="size-4 text-signal-review" />
	{/snippet}
	{#snippet warningIcon()}
		<TriangleAlertIcon class="size-4 text-signal-warn" />
	{/snippet}
</Sonner>
