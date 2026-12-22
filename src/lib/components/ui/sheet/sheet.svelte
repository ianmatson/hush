<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { keepOpenForLayersAbove } from '$lib/components/ui/dialog/layers-above.js';
	import { cn } from '$lib/utils.js';
	import { dragToClose } from './drag-to-close.js';

	let {
		open,
		title,
		sharesKeys = false,
		class: className,
		children,
		onclose,
		onclosecomplete
	}: {
		open: boolean;
		title: string;
		sharesKeys?: boolean;
		class?: string;
		children: Snippet;
		onclose: () => void;
		onclosecomplete?: () => void;
	} = $props();

	let sheet = $state<HTMLElement | null>(null);
	let overlay = $state<HTMLElement | null>(null);

	$effect(() => {
		if (sheet && overlay) return dragToClose(sheet, overlay, () => onclose());
	});

	function focusSheet(e: Event) {
		e.preventDefault();
		sheet?.focus({ preventScroll: true });
	}
</script>

<Dialog.Root
	{open}
	onOpenChange={(next) => next || onclose()}
	onOpenChangeComplete={(next) => next || onclosecomplete?.()}
>
	<Dialog.Portal>
		<Dialog.Overlay
			bind:ref={overlay}
			class="fixed inset-0 z-50 bg-black/30 motion-overlay dark:bg-black/60"
		/>
		<Dialog.Content
			bind:ref={sheet}
			tabindex={-1}
			data-shares-keys={sharesKeys || undefined}
			onOpenAutoFocus={focusSheet}
			onInteractOutside={keepOpenForLayersAbove}
			class={cn(
				'fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-2xl motion-sheet flex-col rounded-t-2xl bg-surface text-popover-foreground shadow-modal outline-none [--surface:var(--popover)] after:absolute after:inset-x-0 after:top-full after:h-24 after:bg-inherit',
				className
			)}
		>
			<Dialog.Title class="sr-only">{title}</Dialog.Title>
			<span
				aria-hidden="true"
				class="pointer-events-none absolute top-1.5 left-1/2 z-10 h-1 w-9 -translate-x-1/2 rounded-full bg-foreground/15"
			></span>
			{@render children()}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
