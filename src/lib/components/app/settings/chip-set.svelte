<script lang="ts" generics="Id extends string">
	import Chip from './chip.svelte';

	let {
		options,
		chosen,
		label,
		onchange
	}: {
		options: readonly { id: Id; label: string; detail?: string | number }[];
		chosen: readonly Id[];
		label: string;
		onchange: (chosen: Id[]) => void;
	} = $props();

	const toggled = (id: Id) =>
		options.map((o) => o.id).filter((other) => (other === id) !== chosen.includes(other));
</script>

<div role="group" aria-label={label} class="flex flex-wrap gap-1.5 pointer-coarse:gap-2">
	{#each options as { id, label, detail } (id)}
		<Chip on={chosen.includes(id)} {detail} onclick={() => onchange(toggled(id))}>{label}</Chip>
	{/each}
</div>
