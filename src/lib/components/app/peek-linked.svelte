<script lang="ts">
	import { itemPagePath } from '$lib/shared/item-page';
	import { STATE, shownStateOf, stateIcon } from '$lib/item-state';
	import { TONE_TEXT } from '$lib/tones';
	import { cn } from '$lib/utils';
	import type { LinkedItem } from '$lib/shared/types';
	import { MENU_LABEL } from '$lib/components/ui/menu-styles';
	import * as Popover from '$lib/components/ui/popover';
	import Link2 from '@lucide/svelte/icons/link-2';
	import { FIELD_BADGE } from './field-badge';

	let { repo, linked }: { repo: string; linked: LinkedItem[] } = $props();

	const inkOf = (l: LinkedItem) => TONE_TEXT[STATE[shownStateOf(l)].tone];
	const only = $derived(linked.length === 1 ? linked[0] : null);
	const reference = (l: LinkedItem) => (l.repo === repo ? `#${l.number}` : `${l.repo}#${l.number}`);
	const heading = $derived(linked[0]?.kind === 'pr' ? 'Pull requests that close this' : 'Closes');
	const summary = $derived(`${heading}: ${linked.map(reference).join(', ')}`);
</script>

<Popover.Root>
	<Popover.Trigger class={FIELD_BADGE} aria-label={summary}>
		{#if only}
			{@const Icon = stateIcon(only)}
			<Icon class={cn('size-3.5', inkOf(only))} />
			<span class="font-normal tabular-nums">#{only.number}</span>
		{:else}
			<Link2 class="size-3.5 text-muted-foreground" />{linked.length}<span
				class="hidden font-normal text-muted-foreground @md:inline">linked</span
			>
		{/if}
	</Popover.Trigger>
	<Popover.Content align="start" class="grid max-h-80 w-80 gap-0 overflow-y-auto p-1 text-ui">
		<p class={MENU_LABEL}>{heading}</p>
		{#each linked as l (`${l.repo}#${l.number}`)}
			{@const Icon = stateIcon(l)}
			<a
				href={itemPagePath(l.repo, l.number, l.kind)}
				class="flex items-start gap-2 rounded-lg px-2 py-1.5 outline-none hover:bg-accent focus-visible:bg-accent"
			>
				<Icon class={cn('mt-0.5 size-4 shrink-0', inkOf(l))} />
				<span class="grid min-w-0">
					<span class="line-clamp-2 wrap-anywhere">{l.title}</span>
					<span class="text-xs text-muted-foreground"
						><span class="tabular-nums">{reference(l)}</span> · {STATE[shownStateOf(l)].label}</span
					>
				</span>
			</a>
		{/each}
	</Popover.Content>
</Popover.Root>
