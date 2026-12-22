<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		id,
		title,
		description,
		action,
		children,
		note
	}: {
		id?: string;
		title: string | Snippet;
		description?: string | Snippet;
		action?: Snippet;
		children: Snippet;
		note?: Snippet;
	} = $props();

	const headingId = $props.id();
</script>

{#snippet words(content: string | Snippet)}
	{#if typeof content === 'string'}{content}{:else}{@render content()}{/if}
{/snippet}

<section {id} aria-labelledby={headingId} class="scroll-mt-20">
	<div class="mb-3 grid gap-0.5">
		<div class="flex items-center justify-between gap-4">
			<h2 id={headingId} class="min-w-0 text-sm font-semibold">{@render words(title)}</h2>
			{#if action}<div class="-my-1 -mr-2 shrink-0">{@render action()}</div>{/if}
		</div>
		{#if description}
			<p class="text-ui text-pretty text-muted-foreground">{@render words(description)}</p>
		{/if}
	</div>
	<div class="divide-y divide-hairline overflow-clip rounded-xl bg-panel shadow-raised">
		{@render children()}
	</div>
	{#if note}
		<p class="mt-3 text-xs text-pretty text-muted-foreground">{@render note()}</p>
	{/if}
</section>
