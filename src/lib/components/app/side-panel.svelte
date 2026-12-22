<script lang="ts" module>
	// Panels docked now (the peek and the alert history can overlap while one slides out).
	let dockedCount = 0;
</script>

<script lang="ts">
	import { fly } from 'svelte/transition';
	import { holdInPlace } from '$lib/hold-in-place';
	import { SLOW_MS, easeOut, unlessCalm } from '$lib/motion';
	import { wideScreen } from '$lib/viewport';
	import { Sheet } from '$lib/components/ui/sheet';
	import PanelFrame, { type PanelContent } from './panel-frame.svelte';

	/**
	 * The right-side panel of the peek and the alert history. Wide screens: docked on the right,
	 * and the page makes room, so the list stays usable. Narrow screens: a bottom sheet.
	 */
	let {
		open,
		title,
		onclosecomplete,
		...content
	}: PanelContent & {
		open: boolean;
		/** The sheet's accessible title (narrow screens). */
		title: string;
		onclosecomplete?: () => void;
	} = $props();

	const docked = $derived(open && wideScreen.current);

	function setDocked(on: boolean) {
		dockedCount = Math.max(0, dockedCount + (on ? 1 : -1));
		holdInPlace(document.querySelector('[data-row-id][data-selected]'), () =>
			document.documentElement.classList.toggle('peek-docked', dockedCount > 0)
		);
	}
	$effect(() => {
		if (!docked) return;
		setDocked(true);
		return () => setDocked(false);
	});
</script>

{#if docked}
	<aside
		class="fixed inset-y-0 right-0 z-30 flex w-(--peek-w) flex-col border-l border-hairline bg-surface shadow-panel [--surface:var(--panel)]"
		aria-label={content.label}
		transition:fly={{ x: '100%', opacity: 1, duration: unlessCalm(SLOW_MS), easing: easeOut }}
		onoutroend={onclosecomplete}
	>
		<PanelFrame {...content} />
	</aside>
{:else}
	<Sheet
		{open}
		{title}
		sharesKeys={!!content.closeCommand}
		onclose={content.onclose}
		{onclosecomplete}
		class="h-[88dvh]"
	>
		<PanelFrame {...content} />
	</Sheet>
{/if}
