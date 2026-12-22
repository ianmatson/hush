<script lang="ts">
	import { on } from 'svelte/events';
	import { itemHoverZone } from '$lib/item-hover.svelte';
	import { ciBadge } from '$lib/ci-badge';
	import {
		TABLE_AVATAR_REM,
		fitTableColumns,
		shownTableColumns,
		tableRowMinRem,
		type TableColumn
	} from '$lib/shared/row-layout';
	import { TONE_TEXT, reasonTone } from '$lib/tones';
	import { cn } from '$lib/utils';
	import * as Avatar from '$lib/components/ui/avatar';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import BellOff from '@lucide/svelte/icons/bell-off';
	import Layers from '@lucide/svelte/icons/layers';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import MarkList from './marks/mark-list.svelte';
	import RowActions from './row-actions.svelte';
	import RowMenu from './row-menu.svelte';
	import RowTime from './row-time.svelte';
	import SelectMark from './select-mark.svelte';
	import type { RowProps } from './dash-row.svelte';

	let {
		item: i,
		columns,
		hideColumnsToFit = true,
		selected = false,
		checked = false,
		selecting = false,
		marks = [],
		onsnooze,
		onmute,
		oncopy,
		onrowclick,
		ontoggle,
		menu,
		stack
	}: RowProps & { columns: TableColumn[]; hideColumnsToFit?: boolean } = $props();

	let row = $state<HTMLElement | null>(null);
	$effect(() => {
		if (selected) row?.scrollIntoView({ block: 'nearest' });
	});

	const BROWSER_DEFAULT_REM_PX = 16;
	const rem = (n: number) => `${n}rem`;
	const remPx =
		parseFloat(getComputedStyle(document.documentElement).fontSize) || BROWSER_DEFAULT_REM_PX;
	let rowWidthPx = $state(0);
	const chosen = $derived(shownTableColumns(columns));
	const shown = $derived(
		hideColumnsToFit && rowWidthPx ? fitTableColumns(chosen, rowWidthPx / remPx) : chosen
	);
	const minWidth = $derived(hideColumnsToFit ? undefined : rem(tableRowMinRem(shown)));
	const template = $derived(
		[rem(TABLE_AVATAR_REM), 'minmax(0,1fr)', ...shown.map((c) => rem(c.widthRem))].join(' ')
	);
	const repoName = $derived(i.repo.split('/')[1]);

	const reasonText = $derived(
		cn(TONE_TEXT[reasonTone(i)], i.state === 'open' && i.turn === 'you' && 'font-medium')
	);
	const reasonOnPhone = $derived(
		i.state === 'open' && i.turn === 'you' && chosen.some((c) => c.id === 'reason')
	);
	const ci = $derived(ciBadge(i.ci));
</script>

<div
	bind:this={row}
	bind:clientWidth={rowWidthPx}
	data-row-id={i.id}
	data-selected={selected || undefined}
	data-checked={checked || undefined}
	style:--table-cols={template}
	style:--table-min-width={minWidth}
	class={cn(
		'group relative flex h-9 scroll-mt-28 scroll-mb-4 items-center gap-2 rounded-lg list-row px-2 text-ui outline-none select-none md:grid md:min-w-(--table-min-width) md:grid-cols-(--table-cols) pointer-coarse:h-11',
		(i.dismissed || i.retained) && 'opacity-60'
	)}
	{@attach (node) => on(node, 'click', onrowclick)}
	{@attach itemHoverZone(() => ({ item: i, marks }))}
	role="option"
	tabindex="-1"
	aria-selected={selected || checked}
>
	<SelectMark {checked} {selecting} label="Select {i.title}" {ontoggle}>
		<Avatar.Root class="size-5">
			<Avatar.Image src={i.authorAvatar} alt="" draggable={false} />
			<Avatar.Fallback class="text-[0.5rem]">{i.author.slice(0, 2).toUpperCase()}</Avatar.Fallback>
		</Avatar.Root>
	</SelectMark>

	<span class="flex min-w-0 flex-1 items-center gap-1.5">
		{#if i.unread}<span class="size-1.5 shrink-0 rounded-full bg-signal-review" aria-label="Unread"
			></span>{/if}
		<a
			href={i.url}
			target="_blank"
			rel="noreferrer"
			draggable="false"
			class={cn('truncate', i.unread ? 'font-semibold' : 'font-medium')}
			onclick={(e) => e.preventDefault()}>{i.title}</a
		>
		{#if i.muted}<BellOff class="size-3 shrink-0 text-muted-foreground" aria-label="Muted" />
		{:else if i.snooze}<AlarmClock
				class="size-3 shrink-0 text-muted-foreground"
				aria-label="Snoozed"
			/>{/if}
		{#if stack}
			<span class="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground tabular-nums"
				><Layers class="size-3" />{stack.position}/{stack.size}</span
			>
		{/if}
	</span>

	{#if reasonOnPhone}
		<span class={cn('max-w-[34%] shrink-0 truncate text-xs md:hidden', reasonText)}
			>{i.turnReason}</span
		>
	{/if}

	{#each shown as column (column.id)}
		{#if column.id === 'reason'}
			<span class={cn('hidden truncate text-xs md:block', reasonText)}>{i.turnReason}</span>
		{:else if column.id === 'repo'}
			<span class="hidden truncate text-xs text-muted-foreground tabular-nums md:block"
				>{repoName} #{i.number}</span
			>
		{:else if column.id === 'author'}
			<span class="hidden truncate text-xs text-muted-foreground md:block">{i.author}</span>
		{:else if column.id === 'categories'}
			<span class="hidden min-w-0 gap-1.5 overflow-hidden md:flex"><MarkList {marks} /></span>
		{:else if column.id === 'categoryNames'}
			<span class="hidden min-w-0 gap-2 overflow-hidden md:flex"
				><MarkList {marks} showNames /></span
			>
		{:else if column.id === 'ci'}
			<span class="hidden md:block">
				{#if ci}<ci.icon class={cn('size-3.5', TONE_TEXT[ci.tone])} aria-label={ci.label} />{/if}
			</span>
		{:else if column.id === 'size'}
			<span class="hidden text-right text-xs text-muted-foreground tabular-nums md:block">
				{#if i.kind === 'pr'}+{i.additions} −{i.deletions}{/if}
			</span>
		{:else if column.id === 'comments'}
			<span
				class="hidden items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums md:flex"
			>
				{#if i.comments}<MessageSquare class="size-3" />{i.comments}{/if}
			</span>
		{:else if column.id === 'time'}
			<RowTime item={i} />
		{/if}
	{/each}

	<RowActions item={i} size="xs" {onsnooze} {onmute} {oncopy} />
	{#if menu}<RowMenu entries={menu} class="pointer-fine:hidden" />{/if}
</div>
