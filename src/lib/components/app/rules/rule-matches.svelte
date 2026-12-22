<script lang="ts">
	import { stateIcon, stateTone } from '$lib/item-state';
	import type { RuleMatches } from '$lib/rule-preview';
	import { itemPagePath } from '$lib/shared/item-page';
	import { counted } from '$lib/shared/text';
	import { TONE_TEXT } from '$lib/tones';
	import { MENU_ITEM } from '$lib/components/ui/menu-styles';
	import * as Popover from '$lib/components/ui/popover';

	let { matches }: { matches: RuleMatches } = $props();

	const MAX_SHOWN = 20;
	const shown = $derived(matches.items.slice(0, MAX_SHOWN));
	const more = $derived(matches.items.length - shown.length);
</script>

<p class="text-xs text-muted-foreground">
	Matches
	{#if shown.length}
		<Popover.Root>
			<Popover.Trigger class="text-link">{counted(matches.items.length, 'item')}</Popover.Trigger>
			<Popover.Content align="start" class="w-[min(28rem,calc(100vw-1rem))] gap-0 p-1">
				<ul class="max-h-72 overflow-y-auto overscroll-contain">
					{#each shown as item (item.id)}
						{@const Icon = stateIcon(item)}
						<li>
							<a
								href={itemPagePath(item.repo, item.number, item.kind)}
								target="_blank"
								class="{MENU_ITEM} hover:bg-accent focus-visible:bg-accent"
							>
								<Icon class={TONE_TEXT[stateTone(item)]} />
								<span class="min-w-0 flex-1 truncate">{item.title}</span>
								<span class="shrink-0 text-xs text-muted-foreground tabular-nums"
									>{item.repo.split('/')[1]} #{item.number}</span
								>
							</a>
						</li>
					{/each}
				</ul>
				{#if more}<p class="px-2 py-1.5 text-xs text-muted-foreground">And {more} more</p>{/if}
			</Popover.Content>
		</Popover.Root>
	{:else}nothing{/if}
	of {matches.total.toLocaleString()} open now{#if matches.jevDecides}. Jev decides the rest{/if}
</p>
