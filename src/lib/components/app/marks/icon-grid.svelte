<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Command as CommandPrimitive } from 'bits-ui';
	import { loadEmojiList } from '$lib/emoji';
	import { ALL_LUCIDE_IDS } from '$lib/mark-icon-components';
	import { MARK_DOT } from '$lib/marks';
	import { MARK_COLORS } from '$lib/shared/categories';
	import {
		allEmojiOptions,
		allLucideOptions,
		EMOJI,
		LUCIDE_ICONS,
		LUCIDE_PREFIX,
		searchIcons,
		type MarkIconOption
	} from '$lib/shared/mark-icons';
	import type { MarkColor } from '$lib/shared/types';
	import * as Command from '$lib/components/ui/command';
	import { cn } from '$lib/utils';
	import MarkIcon from './mark-icon.svelte';

	let {
		icon,
		color,
		label,
		onpick,
		oncolor
	}: {
		icon?: string;
		color: MarkColor;
		label: string;
		onpick: (icon: string | undefined) => void;
		oncolor: (color: MarkColor) => void;
	} = $props();

	const COLUMNS = 8;
	const PAGE = 12 * COLUMNS;
	const NEAR_BOTTOM_PX = 200;
	const NO_ICON: MarkIconOption = { id: 'no-icon', keywords: 'No icon' };

	let query = $state('');
	let limit = $state(PAGE);
	let highlighted = $state(untrack(() => icon ?? NO_ICON.id));
	let allEmoji = $state.raw(EMOJI);
	const allIcons = allLucideOptions(ALL_LUCIDE_IDS);
	onMount(async () => (allEmoji = allEmojiOptions(await loadEmojiList())));

	const asMarks = (icons: MarkIconOption[]) =>
		icons.map(({ id }) => ({ id: `${LUCIDE_PREFIX}${id}`, keywords: id.replaceAll('-', ' ') }));
	const icons = $derived(
		query.trim() ? asMarks(searchIcons(allIcons, query)) : [NO_ICON, ...asMarks(LUCIDE_ICONS)]
	);
	const emoji = $derived(query.trim() ? searchIcons(allEmoji, query) : EMOJI);
	const groups = $derived(
		[
			{ heading: 'Icons', marks: icons.slice(0, limit) },
			{ heading: 'Emoji', marks: emoji.slice(0, Math.max(0, limit - icons.length)) }
		].filter((group) => group.marks.length)
	);
	const iconOf = (mark: MarkIconOption) => (mark === NO_ICON ? undefined : mark.id);

	function showMoreNearBottom({ currentTarget: list }: { currentTarget: HTMLElement }) {
		const below = list.scrollHeight - list.scrollTop - list.clientHeight;
		if (below < NEAR_BOTTOM_PX) limit += PAGE;
	}
</script>

<Command.Root
	bind:value={highlighted}
	columns={COLUMNS}
	label="Icon of {label}"
	shouldFilter={false}
	disableInitialScroll
>
	<Command.Input
		bind:value={query}
		placeholder="Search icons and emoji"
		autocapitalize="off"
		oninput={() => (limit = PAGE)}
	/>
	<div
		class="flex justify-between border-b border-hairline p-1.5"
		role="radiogroup"
		aria-label="Color"
	>
		{#each MARK_COLORS as choice (choice)}
			<button
				type="button"
				role="radio"
				aria-label={choice}
				aria-checked={choice === color}
				class="flex size-8 pressable items-center justify-center rounded-lg outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 aria-checked:bg-accent"
				onclick={() => oncolor(choice)}
			>
				<span class="size-3.5 rounded-full {MARK_DOT[choice]}"></span>
			</button>
		{/each}
	</div>
	<Command.List class="h-64 max-h-64" onscroll={showMoreNearBottom}>
		{#each groups as { heading, marks } (heading)}
			<Command.Group {heading}>
				<div class="grid grid-cols-8">
					{#each marks as mark (mark.id)}
						<CommandPrimitive.Item
							value={mark.id}
							aria-label={mark.keywords}
							onSelect={() => onpick(iconOf(mark))}
							class={cn(
								'flex aspect-square items-center justify-center rounded-lg text-base outline-hidden data-selected:bg-accent',
								iconOf(mark) === icon && 'inset-ring inset-ring-foreground/25'
							)}
						>
							<MarkIcon {color} icon={iconOf(mark)} class="size-4.5" />
						</CommandPrimitive.Item>
					{/each}
				</div>
			</Command.Group>
		{:else}
			<p class="py-8 text-center text-ui text-muted-foreground">Nothing matches “{query}”.</p>
		{/each}
	</Command.List>
</Command.Root>
