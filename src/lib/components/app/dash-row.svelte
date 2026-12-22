<script lang="ts" module>
	import type { StackPlace } from '$lib/item-facts';
	import type { RowMark } from '$lib/marks';
	import type { MenuEntry } from '$lib/menu';
	import type { DashItem } from '$lib/shared/types';

	export interface RowProps {
		item: DashItem;
		/** The keyboard cursor is on this row. */
		selected?: boolean;
		/** Part of the multi-selection. */
		checked?: boolean;
		/** Some row is checked: show checkboxes on every row. */
		selecting?: boolean;
		marks?: RowMark[];
		onsnooze: (i: DashItem) => void;
		onmute: (i: DashItem) => void;
		oncopy: (i: DashItem) => void;
		onrowclick: (e: MouseEvent) => void;
		ontoggle: (e: MouseEvent) => void;
		menu?: () => MenuEntry[];
		stack?: StackPlace;
	}
</script>

<script lang="ts">
	import { itemHoverZone } from '$lib/item-hover.svelte';
	import { ciBadge } from '$lib/ci-badge';
	import { ALWAYS_SHOWN, changedSinceYouLooked, itemFacts } from '$lib/item-facts';
	import { MAX_ROW_LABELS } from '$lib/shared/row-parts';
	import { profileUrl, repoUrl } from '$lib/shared/github-links';
	import { TONE_TEXT, reasonTone } from '$lib/tones';
	import { cn } from '$lib/utils';
	import { phoneWidth } from '$lib/viewport';
	import * as Avatar from '$lib/components/ui/avatar';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Fact from './fact.svelte';
	import GhLabel from './gh-label.svelte';
	import GhLink from './gh-link.svelte';
	import MarkList from './marks/mark-list.svelte';
	import RowActions from './row-actions.svelte';
	import RowMenu from './row-menu.svelte';
	import RowTime from './row-time.svelte';
	import SelectMark from './select-mark.svelte';
	import Tip from './tip.svelte';

	let {
		item: i,
		selected = false,
		checked = false,
		selecting = false,
		marks = [],
		hidden = [],
		onopen,
		onsnooze,
		onmute,
		oncopy,
		onrowclick,
		ontoggle,
		menu,
		stack
	}: RowProps & { hidden?: string[]; onopen: (i: DashItem, url: string) => void } = $props();

	let row = $state<HTMLElement | null>(null);
	$effect(() => {
		if (selected) row?.scrollIntoView({ block: 'nearest' });
	});

	const show = (part: string) => !hidden.includes(part);
	const repoName = $derived(i.repo.split('/')[1]);
	const tone = $derived(reasonTone(i));
	const opensTheSentence = $derived(tone === 'muted' && !phoneWidth.current);
	const ci = $derived(show('ci') ? ciBadge(i.ci) : null);
	const ciIsNew = $derived(changedSinceYouLooked(i, 'ci'));
	const facts = $derived(
		itemFacts(i, stack).filter(
			(fact) => fact.part !== 'ci' && (fact.part === ALWAYS_SHOWN || show(fact.part))
		)
	);
	const labels = $derived(show('labels') ? i.labels.slice(0, MAX_ROW_LABELS) : []);
	const newLabels = $derived(
		new Set(i.changes?.flatMap((c) => c.labels ?? []).map((name) => name.toLowerCase()))
	);
</script>

{#snippet status()}
	<span class="flex h-5 shrink-0 items-center gap-2.5 empty:hidden">
		{#if show('categories') && !show('categoryNames')}<MarkList {marks} />{/if}
		{#if ci}
			<Tip focusable={false} text={ciIsNew ? `${ci.label}: new since you last looked` : ci.label}>
				{#snippet children(props)}
					<span {...props} class={cn('relative', ci.tone !== 'good' && TONE_TEXT[ci.tone])}>
						<ci.icon class="size-3.5" aria-label={ci.label} />
						{#if ciIsNew}
							<span
								class="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-signal-review ring-1 ring-(--row-bg)"
							></span>
						{/if}
					</span>
				{/snippet}
			</Tip>
		{/if}
	</span>
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
	bind:this={row}
	data-row-id={i.id}
	data-selected={selected || undefined}
	data-checked={checked || undefined}
	class={cn(
		'group relative flex scroll-mt-28 scroll-mb-4 items-start gap-3 rounded-xl list-row p-2.5 outline-none select-none sm:px-3',
		(i.dismissed || i.retained) && 'opacity-60'
	)}
	onclick={onrowclick}
	{@attach itemHoverZone(() => ({ item: i, marks }))}
	role="option"
	tabindex="-1"
	aria-selected={selected || checked}
>
	<SelectMark {checked} {selecting} label="Select {i.title}" class="mt-0.5" {ontoggle}>
		<Avatar.Root class="size-8">
			<Avatar.Image src={i.authorAvatar} alt="" draggable={false} />
			<Avatar.Fallback class="text-2xs">{i.author.slice(0, 2).toUpperCase()}</Avatar.Fallback>
		</Avatar.Root>
		{#if i.unread}
			<span
				class="absolute -top-px -right-px size-2.5 rounded-full bg-signal-review ring-2 ring-(--row-bg)"
				aria-label="Unread"
			></span>
		{/if}
	</SelectMark>

	<div class="grid min-w-0 flex-1 gap-1">
		<a
			href={i.url}
			target="_blank"
			rel="noreferrer"
			draggable="false"
			class={cn(
				'line-clamp-2 text-sm wrap-anywhere sm:line-clamp-1',
				i.unread ? 'font-semibold' : 'font-medium'
			)}
			onclick={(e) => e.preventDefault()}>{i.title}</a
		>

		<div
			class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground"
		>
			{#if !opensTheSentence}
				<Fact label={i.turnReason} {tone} filled={tone !== 'muted'} />
			{/if}
			{#if phoneWidth.current}{@render status()}{/if}
			<span class="dot-separated flex h-5 min-w-0 items-center whitespace-nowrap">
				{#if opensTheSentence}<span class="shrink-0">{i.turnReason}</span>{/if}
				<span class="flex min-w-14 items-center">
					<GhLink href={repoUrl(i.repo)} class="truncate" insideRow>{repoName}</GhLink>
					<GhLink href={i.url} class="ml-1 shrink-0 tabular-nums" insideRow>#{i.number}</GhLink>
				</span>
				{#if show('author')}
					<span class="min-w-0 shrink-[3] truncate"
						><GhLink href={profileUrl(i.author, i.authorIsBot)} insideRow>{i.author}</GhLink></span
					>
				{/if}
				{#if i.kind === 'pr' && show('size')}
					<span class="hidden shrink-0 tabular-nums sm:inline">+{i.additions} −{i.deletions}</span>
				{/if}
				{#if i.comments && show('comments')}
					<span class="flex shrink-0 items-center tabular-nums"
						><MessageSquare class="mr-1 size-3" aria-label="Comments" />{i.comments}</span
					>
				{/if}
			</span>
			{#each facts as fact (fact.part + fact.label)}<Fact {...fact} />{/each}
			{#if show('categories') && show('categoryNames')}<MarkList {marks} showNames />{/if}
			{#each labels as label (label.name)}
				<GhLabel {label} repo={i.repo} isNew={newLabels.has(label.name.toLowerCase())} insideRow />
			{/each}
		</div>
	</div>

	<div class="flex shrink-0 flex-col items-end justify-between self-stretch">
		<div class="flex h-5 items-center gap-2.5 text-muted-foreground">
			{#if !phoneWidth.current}{@render status()}{/if}
			{#if show('time')}<RowTime item={i} class="sm:min-w-10" />{/if}
		</div>
		{#if menu}<RowMenu entries={menu} class="-mr-1 pointer-fine:hidden" />{/if}
	</div>

	<RowActions item={i} {onsnooze} {onmute} {oncopy} {onopen} />
</div>
