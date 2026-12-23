<script lang="ts">
	import { fold } from '$lib/motion';

	let { title, body, onopen }: { title: string; body: string[]; onopen?: () => void } = $props();
</script>

<div
	class="relative grid w-full gap-1 rounded-2xl bg-popover px-3.5 pt-3 pb-2.5 text-left text-xs text-popover-foreground shadow-modal"
>
	<p class="flex items-center gap-1.5 text-2xs text-muted-foreground">
		<img src="/icon.svg" alt="" class="size-4 rounded-[5px]" />
		<span class="font-medium">Hush</span>
		<span class="ml-auto">now</span>
	</p>
	{#if onopen}
		<button
			type="button"
			class="grid pressable grid-cols-1 text-left outline-none before:absolute before:inset-0 before:rounded-2xl focus-visible:before:ring-3 focus-visible:before:ring-ring/50"
			onclick={onopen}
		>
			{@render text()}
		</button>
	{:else}
		<p class="grid grid-cols-1">{@render text()}</p>
	{/if}
</div>

{#snippet text()}
	<span class="truncate font-semibold">{title}</span>
	{#each body as line (line)}
		<span class="truncate text-muted-foreground" transition:fold>{line}</span>
	{/each}
{/snippet}
