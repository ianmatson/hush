<script lang="ts">
	import { itemPagePath } from '$lib/shared/item-page';
	import { STATE, shownStateOf, stateIcon } from '$lib/item-state';
	import { cn } from '$lib/utils';
	import type { LinkedItem } from '$lib/shared/types';
	import * as Popover from '$lib/components/ui/popover';
	import Link2 from '@lucide/svelte/icons/link-2';
	import { FIELD_BADGE } from './field-badge';

	let { repo, linked }: { repo: string; linked: LinkedItem[] } = $props();

	const TONE: Record<string, string> = {
		open: 'text-signal-merge',
		draft: 'text-muted-foreground',
		merged: 'text-signal-reply',
		closed: 'text-signal-fail'
	};

	const only = $derived(linked.length === 1 ? linked[0] : null);
	const reference = (l: LinkedItem) => (l.repo === repo ? `#${l.number}` : `${l.repo}#${l.number}`);
	const heading = $derived(linked[0]?.kind === 'pr' ? 'Pull requests that close this' : 'Closes');
	const summary = $derived(`${heading}: ${linked.map(reference).join(', ')}`);
</script>

<Popover.Root>
	<Popover.Trigger class={FIELD_BADGE} aria-label={summary}>
		{#if only}
			{@const Icon = stateIcon(only)}
			<Icon class={cn('size-3.5', TONE[shownStateOf(only)])} />
			<span class="font-mono font-normal">#{only.number}</span>
		{:else}
			<Link2 class="size-3.5 text-muted-foreground" />{linked.length}<span
				class="hidden font-normal text-muted-foreground @md:inline">linked</span
			>
		{/if}
	</Popover.Trigger>
	<Popover.Content align="start" class="grid max-h-80 w-80 gap-1 overflow-y-auto p-2 text-sm">
		<p class="px-1 pb-1 text-xs font-medium text-muted-foreground">{heading}</p>
		{#each linked as l (`${l.repo}#${l.number}`)}
			{@const Icon = stateIcon(l)}
			{@const shown = shownStateOf(l)}
			<a
				href={itemPagePath(l.repo, l.number, l.kind)}
				class="flex items-start gap-2 rounded-md px-1 py-1 hover:bg-muted"
			>
				<Icon class={cn('mt-0.5 size-4 shrink-0', TONE[shown])} />
				<span class="grid min-w-0">
					<span class="line-clamp-2">{l.title}</span>
					<span class="text-xs text-muted-foreground"
						><span class="font-mono">{reference(l)}</span> · {STATE[shown].label}</span
					>
				</span>
			</a>
		{/each}
	</Popover.Content>
</Popover.Root>
