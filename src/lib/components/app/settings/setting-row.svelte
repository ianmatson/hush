<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fold } from '$lib/motion';

	let {
		id,
		label,
		description,
		media,
		children,
		open = true,
		extra
	}: {
		id?: string;
		label: string;
		description?: string | Snippet;
		media?: Snippet;
		children?: Snippet;
		open?: boolean;
		extra?: Snippet;
	} = $props();
</script>

<div class="px-4 py-3">
	<div class="flex flex-wrap items-center gap-x-6 gap-y-2">
		<svelte:element
			this={id ? 'label' : 'div'}
			for={id}
			class={['flex min-w-0 flex-1 items-center gap-3', description ? 'basis-40' : 'basis-auto']}
		>
			{@render media?.()}
			<span class="grid min-w-0 gap-0.5">
				<span class="text-sm wrap-anywhere">{label}</span>
				{#if description}
					<span class="text-xs text-pretty text-muted-foreground">
						{#if typeof description === 'string'}{description}{:else}{@render description()}{/if}
					</span>
				{/if}
			</span>
		</svelte:element>
		{#if children}
			<div class="ml-auto flex max-w-full items-center gap-2">{@render children()}</div>
		{/if}
	</div>
	{#if extra && open}
		<div transition:fold><div class="pt-3">{@render extra()}</div></div>
	{/if}
</div>
