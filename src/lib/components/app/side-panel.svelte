<script lang="ts" module>
	// Panels docked now (the peek and the alert history can overlap while one slides out).
	let dockedCount = 0;
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import { SLOW_MS, easeOut, unlessCalm } from '$lib/motion';
	import { ui } from '$lib/ui.svelte';
	import { wideScreen } from '$lib/viewport';
	import { Sheet } from '$lib/components/ui/sheet';
	import X from '@lucide/svelte/icons/x';
	import IconButton from './icon-button.svelte';
	import ScrollToBottom from './scroll-to-bottom.svelte';

	/**
	 * The right-side panel of the peek and the alert history. Wide screens: docked on the right,
	 * and the page makes room, so the list stays usable. Narrow screens: a bottom sheet.
	 */
	let {
		open,
		onclose,
		label,
		title,
		closeCommand,
		start,
		actions,
		children,
		footer,
		contentKey,
		onclosecomplete,
		scrollToBottom = false
	}: {
		open: boolean;
		onclose: () => void;
		/** The panel's accessible name (and the close button's). */
		label: string;
		/** The sheet's accessible title (narrow screens). */
		title: string;
		closeCommand?: string;
		start?: Snippet;
		/** Buttons before the close button. */
		actions?: Snippet;
		children: Snippet;
		footer?: Snippet;
		contentKey?: string;
		onclosecomplete?: () => void;
		scrollToBottom?: boolean;
	} = $props();

	let scroller = $state<HTMLElement | null>(null);
	let scrollContent = $state<HTMLElement | null>(null);
	let scrolledKey: string | undefined;
	$effect(() => {
		const key = contentKey;
		if (!scroller || key === undefined || key === scrolledKey) return;
		scrolledKey = key;
		scroller.scrollTop = 0;
	});
	const docked = $derived(open && wideScreen.current);

	function setDocked(on: boolean) {
		dockedCount = Math.max(0, dockedCount + (on ? 1 : -1));
		ui.peekDocked = dockedCount > 0;
		document.documentElement.classList.toggle('peek-docked', dockedCount > 0);
	}
	$effect(() => {
		if (!docked) return;
		setDocked(true);
		return () => setDocked(false);
	});

	function keepOpenForSuggestions(e: Event) {
		if (e.target instanceof Element && e.target.closest('[data-suggest-menu]')) e.preventDefault();
	}
</script>

{#snippet panel()}
	<div
		class="flex h-[calc(var(--header-h)+1px)] shrink-0 items-center gap-1 border-b border-hairline px-3 pointer-coarse:gap-2.5"
	>
		{@render start?.()}
		<div class="ml-auto flex items-center gap-1 pointer-coarse:gap-2.5">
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
			class="flex shrink-0 flex-wrap items-center gap-1 border-t border-hairline px-3 py-2 max-lg:pb-[max(0.5rem,env(safe-area-inset-bottom))] pointer-coarse:gap-2.5"
		>
			{@render footer()}
		</div>
	{/if}
{/snippet}

{#if docked}
	<aside
		class="fixed inset-y-0 right-0 z-30 flex w-(--peek-w) flex-col border-l border-hairline bg-surface shadow-panel [--surface:var(--panel)]"
		aria-label={label}
		transition:fly={{ x: '100%', opacity: 1, duration: unlessCalm(SLOW_MS), easing: easeOut }}
		onoutroend={onclosecomplete}
	>
		{@render panel()}
	</aside>
{:else}
	<Sheet
		{open}
		{title}
		{onclose}
		{onclosecomplete}
		onInteractOutside={keepOpenForSuggestions}
		class="h-[88dvh]"
	>
		{@render panel()}
	</Sheet>
{/if}
