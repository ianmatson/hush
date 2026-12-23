<script lang="ts">
	import { KEEP_CLOSED_HOURS } from '$lib/shared/closed-items';
	import { hideChoices } from '$lib/shared/hideable';
	import type { Hideable, ItemView } from '$lib/shared/types';
	import Chip from './settings/chip.svelte';

	let { view, onchange }: { view: ItemView; onchange: (hide: Hideable[]) => void } = $props();
</script>

<div role="group" aria-label="Also show" class="flex flex-wrap gap-1.5">
	{#each hideChoices(view) as { kind, label, hidden, toggled } (kind)}
		<Chip
			on={!hidden}
			detail={kind === 'closed' ? `${KEEP_CLOSED_HOURS} h` : undefined}
			onclick={() => onchange(toggled)}>{label}</Chip
		>
	{/each}
</div>
