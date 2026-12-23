<script lang="ts">
	import { labelUrl } from '$lib/shared/github-links';
	import { cn } from '$lib/utils';
	import GhLink from './gh-link.svelte';
	import Tip from './tip.svelte';

	let {
		label,
		repo,
		insideRow = false,
		isNew = false,
		class: className
	}: {
		label: { name: string; color: string };
		repo?: string;
		insideRow?: boolean;
		isNew?: boolean;
		class?: string;
	} = $props();

	const pill = $derived(
		cn(
			'inline-flex h-5 max-w-48 min-w-0 items-center gap-1.5 rounded-full border border-hairline px-2 text-xs whitespace-nowrap text-muted-foreground',
			isNew && 'border-signal-review/60 bg-signal-review/8 text-foreground',
			className
		)
	);
</script>

{#snippet content()}
	<span
		class="size-2 shrink-0 rounded-full inset-ring inset-ring-foreground/10"
		style:background="#{label.color}"
	></span>
	<span class="truncate">{label.name}</span>
{/snippet}

<Tip focusable={false} text={isNew ? 'Added since you last looked' : undefined}>
	{#snippet children(props)}
		{#if repo}
			<GhLink
				{...props}
				href={labelUrl(repo, label.name)}
				class={cn(pill, 'hover:no-underline')}
				{insideRow}>{@render content()}</GhLink
			>
		{:else}
			<span {...props} class={pill}>{@render content()}</span>
		{/if}
	{/snippet}
</Tip>
