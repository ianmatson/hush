<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export interface PanelContent {
		/** The panel's accessible name (and the close button's). */
		label: string;
		closeCommand?: string;
		start?: Snippet;
		/** Buttons before the close button. */
		actions?: Snippet;
		children: Snippet;
		footer?: Snippet;
		contentKey?: string;
		scrollToBottom?: boolean;
		onclose: () => void;
	}
</script>

<script lang="ts">
	import { raiseToasts } from '$lib/ui.svelte';
	import { wideScreen } from '$lib/viewport';
	import X from '@lucide/svelte/icons/x';
	import IconButton from './icon-button.svelte';
	import ScrollToBottom from './scroll-to-bottom.svelte';

	let {
		label,
		closeCommand,
		start,
		actions,
		children,
		footer,
		contentKey,
		scrollToBottom = false,
		onclose
	}: PanelContent = $props();

	let scroller = $state<HTMLElement | null>(null);
	let scrollContent = $state<HTMLElement | null>(null);
	let scrolledKey: string | undefined;
	$effect(() => {
		const key = contentKey;
		if (!scroller || key === undefined || key === scrolledKey) return;
		scrolledKey = key;
		scroller.scrollTop = 0;
	});
</script>

<div
	class="flex h-[calc(var(--header-h)+1px)] shrink-0 items-center gap-controls border-b border-hairline px-3"
>
	{@render start?.()}
	<div class="ml-auto flex items-center gap-controls">
		{@render actions?.()}
		<IconButton
			icon={X}
			label="Close {label}"
			tip="Close"
			command={closeCommand}
			onclick={onclose}
		/>
	</div>
</div>
<div class="relative flex min-h-0 flex-1 flex-col">
	<div
		bind:this={scroller}
		class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
	>
		<div bind:this={scrollContent}>{@render children()}</div>
	</div>
	{#if scrollToBottom}
		<ScrollToBottom {scroller} content={scrollContent} class="absolute right-3 bottom-3" />
	{/if}
</div>
{#if footer}
	<div
		{@attach !wideScreen.current && raiseToasts}
		class="flex shrink-0 flex-wrap items-center gap-controls border-t border-hairline px-3 py-2 max-lg:pb-[max(0.5rem,env(safe-area-inset-bottom))]"
	>
		{@render footer()}
	</div>
{/if}
