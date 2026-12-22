<script lang="ts">
	import { changeFact } from '$lib/item-facts';
	import type { Change } from '$lib/shared/types';
	import Fact from './fact.svelte';

	/** What changed since you last looked ("+2 commits", "CI fails", "@alice approved"). The row
	 *  leaves out what it already says (see badges.ts). */
	let { changes, max = 4 }: { changes: Change[]; max?: number } = $props();
</script>

{#each changes.slice(0, max) as c (c.kind + c.text)}
	<Fact {...changeFact(c)} />
{/each}
