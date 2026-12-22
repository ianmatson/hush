<script lang="ts">
	import { SLOW_MS, fold } from '$lib/motion';
	import { matchesOf } from '$lib/rule-preview';
	import DashRow from '$lib/components/app/dash-row.svelte';
	import { GITHUB_MARK } from '../github-mark';
	import { DEMO_ME, DEMO_REVIEWS } from './demo-data';
	import { itemOf } from './demo-subject';
	import { playOnce, typing } from './scene';

	const GITHUB_WORDS = 'is:open review-requested:@me updated:>@today-14d';
	const HUSH_WORDS = ['size:<100', '-author:bots'];
	const LEFT_AFTER = [38, 16, 9];
	const TYPES_AFTER_MS = 900;
	const ROWS = 4;

	const items = DEMO_REVIEWS.map(itemOf);

	let typed = $state('');

	const complete = $derived(
		HUSH_WORDS.filter((_, n) => typed.length >= HUSH_WORDS.slice(0, n + 1).join(' ').length)
	);
	const kept = $derived(LEFT_AFTER[complete.length]);
	const rows = $derived(
		(
			matchesOf(complete.join(' '), DEMO_ME.login, { categoryGroups: [] }, items)?.items ?? items
		).slice(0, ROWS)
	);
</script>

{#snippet unbroken(words: string)}
	{#each words.split(' ') as word, n (n)}{' '}<span class="whitespace-nowrap">{word}</span>{/each}
{/snippet}

{#snippet part(who: 'GitHub finds' | 'Hush keeps', words: string, count: number | null)}
	<p class="flex h-6 items-center gap-2.5 text-ui">
		{#if who === 'GitHub finds'}
			<svg viewBox="0 0 16 16" class="size-4 shrink-0 fill-current"><path d={GITHUB_MARK} /></svg>
		{:else}
			<img src="/icon.svg" alt="" class="size-4 shrink-0 rounded-[4px]" />
		{/if}
		<span class="w-24 shrink-0 font-medium">{who}</span>
		<span class="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">{words}</span>
		<span class="font-medium tabular-nums">{count ?? '–'}</span>
	</p>
{/snippet}

<div
	class="grid grid-cols-1 rounded-2xl bg-surface text-left text-sm shadow-float"
	inert
	{@attach playOnce(typing(HUSH_WORDS.join(' '), TYPES_AFTER_MS, (next) => (typed = next)))}
>
	<div class="p-4 pb-3">
		<p
			class="min-h-15 rounded-lg bg-background px-3 py-2.5 font-mono text-xs leading-5 wrap-anywhere shadow-raised ring-3 ring-ring/35"
		>
			{@render unbroken(GITHUB_WORDS)}<span class="text-signal-review"
				>{@render unbroken(typed)}</span
			><span class="-mb-1 inline-block h-4 w-px bg-foreground"></span>
		</p>
	</div>
	<div class="grid grid-cols-1 gap-1 px-4 pb-4">
		{@render part('GitHub finds', GITHUB_WORDS, LEFT_AFTER[0])}
		{@render part('Hush keeps', complete.join(' '), complete.length ? kept : null)}
	</div>
	<div class="border-t border-hairline p-1">
		{#each rows as item (item.id)}
			<div transition:fold={{ duration: SLOW_MS }}>
				<DashRow {item} />
			</div>
		{/each}
		<p class="px-3 pt-1 pb-3 text-xs text-muted-foreground tabular-nums">
			And {kept - rows.length} more
		</p>
	</div>
</div>
