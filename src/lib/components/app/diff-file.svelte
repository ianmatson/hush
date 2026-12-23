<script lang="ts" module>
	import { SvelteMap } from 'svelte/reactivity';
	import type { HighlightedToken } from '$lib/highlight';
	import type { GapReveal } from '$lib/shared/diff';

	const revealsByFile = new SvelteMap<string, (GapReveal | undefined)[]>();
	const NO_REVEALS: (GapReveal | undefined)[] = [];
	const HIGHLIGHTED_FILE_LINES_LIMIT = 5000;

	const HIGHLIGHT_CACHE_LIMIT = 300;
	const highlightCache = new Map<string, HighlightedToken[][][] | null>();

	function rememberHighlight(key: string, tokens: HighlightedToken[][][] | null) {
		highlightCache.set(key, tokens);
		if (highlightCache.size <= HIGHLIGHT_CACHE_LIMIT) return;
		const oldest = highlightCache.keys().next().value;
		if (oldest !== undefined) highlightCache.delete(oldest);
	}
</script>

<script lang="ts">
	import {
		EXPAND_STEP,
		fileAnchor,
		hiddenInGap,
		hunkGaps,
		revealedGapLines,
		languageForPath,
		lineElementId,
		lineAnchors,
		parsePatch,
		placeThreads,
		sharesSideWithEnds,
		splitRows,
		type DiffHunk,
		type DiffLine,
		type DiffLineTarget,
		type DiffLineSide,
		type FileViewedState,
		type FoldReason,
		type LineAt,
		type LineRange,
		type PullFile,
		type PullFileStatus,
		type ReviewThread as ReviewThreadData
	} from '$lib/shared/diff';
	import { untrack, type Component, type Snippet } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { cn } from '$lib/utils';
	import { fileLinesQuery, queryClient } from '$lib/queries';
	import { counted } from '$lib/shared/text';
	import { highlightHunks } from '$lib/highlight';
	import { changedWordsIn } from '$lib/changed-words';
	import { DIFF_CELL, DIFF_LINE_LOOK } from '$lib/diff-styles';
	import type { Tone } from '$lib/tones';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import ChevronsDown from '@lucide/svelte/icons/chevrons-down';
	import ChevronsUp from '@lucide/svelte/icons/chevrons-up';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import Plus from '@lucide/svelte/icons/plus';
	import CodeLine from './code-line.svelte';
	import CopyButton from './copy-button.svelte';
	import DiffStat from './diff-stat.svelte';
	import Disclosure from './disclosure.svelte';
	import Fact from './fact.svelte';
	import FilePath from './file-path.svelte';
	import IconButton from './icon-button.svelte';
	import ReviewThread from './review-thread.svelte';
	import Tip from './tip.svelte';

	let {
		repo,
		number,
		file,
		folded,
		foldReason,
		viewedState,
		split,
		threads,
		ontoggle,
		onviewed,
		selection,
		targetLine,
		targetThread,
		canComment,
		onselect,
		composer
	}: {
		repo: string;
		number: number;
		file: PullFile;
		folded: boolean;
		foldReason: FoldReason;
		viewedState: FileViewedState | undefined;
		split: boolean;
		threads: ReviewThreadData[];
		ontoggle: () => void;
		onviewed: () => void;
		selection: LineRange | null;
		targetLine: DiffLineTarget | null;
		targetThread: string | null;
		canComment: boolean;
		onselect: (lines: LineRange) => void;
		composer: Snippet<[LineRange, DiffHunk]>;
	} = $props();

	let pressed = $state.raw<LineRange | null>(null);
	const picked = $derived(pressed ?? selection);
	const isPicked = (h: number, at: number) =>
		!!picked &&
		picked.hunk === h &&
		at >= Math.min(picked.from, picked.to) &&
		at <= Math.max(picked.from, picked.to);
	const isPickedHalf = (line: DiffLine, h: number, at: number) =>
		!!picked && isPicked(h, at) && sharesSideWithEnds(hunks[h], picked, line);
	const endsAt = (lines: LineRange, h: number, cells: (LineAt | null)[]) =>
		lines.hunk === h && cells.some((cell) => cell?.at === Math.max(lines.from, lines.to));
	const linesTo = (hunk: number, at: number, extend: boolean): LineRange => ({
		hunk,
		from: extend && selection?.hunk === hunk ? selection.from : at,
		to: at
	});
	function press(e: PointerEvent, hunk: number, at: number) {
		if (e.button !== 0) return;
		e.preventDefault();
		pressed = linesTo(hunk, at, e.shiftKey);
	}
	function dragOver(line: DiffLine, hunk: number, at: number) {
		if (pressed?.hunk === hunk && line.kind !== 'note') pressed = { ...pressed, to: at };
	}
	function release() {
		if (pressed) onselect(pressed);
		pressed = null;
	}

	const hunks = $derived(file.patch ? parsePatch(file.patch) : []);
	const placed = $derived(placeThreads(threads, hunks));
	const numberCellId = (value: number | null, side: DiffLineSide) =>
		value === null ? undefined : lineElementId(file.filename, { side, line: value });
	const isTargetLine = (value: number | null, side: DiffLineSide) =>
		!!targetLine && targetLine.side === side && targetLine.line === value;
	const MARKED_NUMBER_TONE = 'bg-signal-review/25 text-foreground';
	const COLUMNS = 4;
	const codeCell = $derived(cn(DIFF_CELL.code, split && 'pl-4'));
	const commentButtonClass = $derived(
		cn(
			'absolute inset-y-0 cursor-pointer outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset',
			split ? '-left-(--number-width) w-[calc(var(--number-width)+1rem)]' : '-right-4 -left-full'
		)
	);
	const openThreadCount = $derived(threads.filter((t) => !t.resolved).length);
	function threadsAt(cells: (LineAt | null)[]): ReviewThreadData[] {
		const anchors = new Set(cells.flatMap((cell) => (cell ? lineAnchors(cell.line) : [])));
		return [...anchors].flatMap((anchor) => placed.atLine.get(anchor) ?? []);
	}
	const language = $derived(languageForPath(file.filename));

	let highlighted = $state.raw<{
		hunks: DiffHunk[];
		tokens: HighlightedToken[][][] | null;
	} | null>(null);
	const tokens = $derived(highlighted?.hunks === hunks ? highlighted.tokens : null);
	const changedWords = $derived(hunks.map(changedWordsIn));
	const NEAR_VIEW_MARGIN = '1200px 0px';
	let section = $state<HTMLElement | null>(null);
	let nearView = $state(false);
	$effect(() => {
		if (!section || nearView) return;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) nearView = true;
			},
			{ rootMargin: NEAR_VIEW_MARGIN }
		);
		observer.observe(section);
		return () => observer.disconnect();
	});

	$effect(() => {
		const forHunks = hunks;
		const forLanguage = language;
		if (!nearView || folded || !forLanguage || !forHunks.length) return;
		if (untrack(() => highlighted?.hunks === forHunks)) return;
		const cacheKey = `${forLanguage}\n${file.patch}`;
		if (highlightCache.has(cacheKey)) {
			highlighted = { hunks: forHunks, tokens: highlightCache.get(cacheKey) ?? null };
			return;
		}
		let current = true;
		void highlightHunks(forHunks, forLanguage)
			.then((result) => {
				rememberHighlight(cacheKey, result);
				if (current) highlighted = { hunks: forHunks, tokens: result };
			})
			.catch(() => {});
		return () => {
			current = false;
		};
	});

	type ExpandFrom = 'top' | 'bottom' | 'all';
	const expandable = $derived(!!file.sha && !!file.patch && file.status !== 'removed');
	const revealKey = $derived(`${file.sha}\n${file.patch}`);
	const reveals = $derived(revealsByFile.get(revealKey) ?? NO_REVEALS);
	const linesQuery = $derived(fileLinesQuery(repo, number, file.sha ?? ''));
	const linesQ = createQuery(() => ({ ...linesQuery, enabled: expandable && reveals.length > 0 }));
	const fileLines = $derived(linesQ.data ?? null);
	const gaps = $derived(hunkGaps(hunks, fileLines ? fileLines.length : null));
	const numberWidth = $derived.by(() => {
		const { oldStart, newStart, count } = gaps[hunks.length];
		const lastNumber = Math.max(oldStart, newStart) + (count ?? 0) - 1;
		return `calc(${String(lastNumber).length}ch + 1rem)`;
	});
	const shownGapLines = $derived(
		gaps.map((gap, g) => revealedGapLines(gap, reveals[g], fileLines ?? []))
	);
	const hiddenBefore = (g: number) => (expandable ? hiddenInGap(gaps[g], reveals[g]) : 0);
	const linesAreSkipped = (g: number) =>
		gaps[g].count !== 0 && !(expandable && hiddenBefore(g) === 0);
	let expanding = $state<string | null>(null);
	const expandKey = (g: number, from: ExpandFrom) => `${g}:${from}`;

	async function expand(g: number, from: ExpandFrom) {
		expanding = expandKey(g, from);
		const key = revealKey;
		const patchHunks = hunks;
		try {
			const lines = await queryClient.fetchQuery(linesQuery);
			const count = hunkGaps(patchHunks, lines.length)[g].count ?? 0;
			const shown = revealsByFile.get(key) ?? NO_REVEALS;
			const now = shown[g] ?? { fromTop: 0, fromBottom: 0 };
			const next = [...shown];
			next[g] =
				from === 'all'
					? { fromTop: count, fromBottom: 0 }
					: from === 'top'
						? { ...now, fromTop: now.fromTop + EXPAND_STEP }
						: { ...now, fromBottom: now.fromBottom + EXPAND_STEP };
			revealsByFile.set(key, next);
		} catch (err) {
			toast.error((err as Error).message, { description: file.filename });
		} finally {
			expanding = null;
		}
	}

	let highlightedFile = $state.raw<{ lines: string[]; tokens: HighlightedToken[][] } | null>(null);
	const fileTokens = $derived(highlightedFile?.lines === fileLines ? highlightedFile.tokens : null);
	$effect(() => {
		const lines = fileLines;
		const forLanguage = language;
		if (!lines || !forLanguage || lines.length > HIGHLIGHTED_FILE_LINES_LIMIT) return;
		if (untrack(() => highlightedFile?.lines === lines)) return;
		let current = true;
		const wholeFile = {
			lines: lines.map((text): DiffLine => ({
				kind: 'context',
				text,
				oldLine: null,
				newLine: null
			}))
		};
		void highlightHunks([wholeFile], forLanguage)
			.then((result) => {
				if (current && result?.[0]) highlightedFile = { lines, tokens: result[0] };
			})
			.catch(() => {});
		return () => {
			current = false;
		};
	});

	const STATUS: Partial<Record<PullFileStatus, { label: string; tone: Tone }>> = {
		added: { label: 'Added', tone: 'good' },
		removed: { label: 'Deleted', tone: 'bad' },
		renamed: { label: 'Renamed', tone: 'muted' },
		copied: { label: 'Copied', tone: 'muted' }
	};
	const FOLDED_BECAUSE: Partial<Record<NonNullable<FoldReason>, string>> = {
		generated: 'Generated',
		large: 'Large diff'
	};
	const status = $derived(STATUS[file.status]);
	const foldedBecause = $derived(folded && foldReason ? FOLDED_BECAUSE[foldReason] : undefined);
	const EXPAND_ICON: Record<ExpandFrom, Component> = {
		top: ChevronsDown,
		bottom: ChevronsUp,
		all: ChevronsUpDown
	};
</script>

{#snippet code(line: DiffLine, h: number, l: number)}<CodeLine
		{line}
		tokens={tokens?.[h]?.[l]}
		changed={changedWords[h].get(l)}
	/>{/snippet}

{#snippet revealedCode(line: DiffLine)}<CodeLine
		{line}
		tokens={fileTokens?.[(line.newLine ?? 0) - 1]}
	/>{/snippet}

{#snippet expandButton(g: number, from: ExpandFrom, label: string)}
	<Tip text={label}>
		{#snippet children(props)}
			{@const loading = expanding === expandKey(g, from)}
			{@const Icon = loading ? LoaderCircle : EXPAND_ICON[from]}
			<button
				{...props}
				type="button"
				class="flex h-6 w-full items-center justify-center text-muted-foreground transition-colors hover:bg-foreground/6 hover:text-foreground disabled:opacity-60"
				aria-label={label}
				disabled={!!expanding}
				onclick={() => expand(g, from)}
			>
				<Icon class={cn('size-3.5', loading && 'animate-spin')} />
			</button>
		{/snippet}
	</Tip>
{/snippet}

{#snippet expandButtons(g: number)}
	{@const hidden = hiddenBefore(g)}
	{@const first = g === 0}
	{@const last = g === hunks.length}
	{#if hidden !== 0}
		{#if hidden !== null && hidden <= EXPAND_STEP}
			{@render expandButton(g, 'all', `Show ${counted(hidden, 'hidden line')}`)}
		{:else}
			{#if !first}{@render expandButton(g, 'top', `Show ${EXPAND_STEP} more lines below`)}{/if}
			{#if !last}{@render expandButton(g, 'bottom', `Show ${EXPAND_STEP} more lines above`)}{/if}
		{/if}
	{/if}
{/snippet}

{#snippet revealedRows(lines: DiffLine[])}
	{#each lines as line (line.newLine)}
		<tr>
			<td id={numberCellId(line.oldLine, 'L')} class={DIFF_CELL.number}>{line.oldLine}</td>
			{#if split}<td class={codeCell}>{@render revealedCode(line)}</td>{/if}
			<td id={numberCellId(line.newLine, 'R')} class={DIFF_CELL.number}>{line.newLine}</td>
			{#if !split}<td></td>{/if}
			<td class={codeCell}>{@render revealedCode(line)}</td>
		</tr>
	{/each}
{/snippet}

{#snippet hunkStart(hunk: DiffHunk, g: number)}
	{@render revealedRows(shownGapLines[g].top)}
	{#if linesAreSkipped(g)}
		<tr class="bg-foreground/3 text-muted-foreground">
			<td colspan={split ? 1 : 2} class="h-6 p-0">{@render expandButtons(g)}</td>
			<td colspan={split ? 3 : 2} class="truncate pr-3 pl-4">{hunk.section}</td>
		</tr>
	{/if}
	{@render revealedRows(shownGapLines[g].bottom)}
{/snippet}

{#snippet fileEnd()}
	{@const g = hunks.length}
	{#if expandable && hunks.length}
		<tbody>
			{@render revealedRows(shownGapLines[g].top)}
			{#if hiddenBefore(g) !== 0}
				<tr class="bg-foreground/3 text-muted-foreground">
					<td colspan={split ? 1 : 2} class="h-6 p-0">{@render expandButtons(g)}</td>
					<td colspan={split ? 3 : 2}></td>
				</tr>
			{/if}
		</tbody>
	{/if}
{/snippet}

{#snippet conversations(threads: ReviewThreadData[])}
	<div class="grid max-w-3xl grid-cols-1 gap-2">
		{#each threads as thread (thread.id)}
			<ReviewThread {repo} {number} {thread} highlighted={thread.id === targetThread} />
		{/each}
	</div>
{/snippet}

{#snippet belowLines(h: number, cells: (LineAt | null)[])}
	{@const threadsHere = threadsAt(cells)}
	{#if threadsHere.length}
		<tr><td colspan={COLUMNS} class="p-2">{@render conversations(threadsHere)}</td></tr>
	{/if}
	{#if selection && endsAt(selection, h, cells)}
		<tr>
			<td colspan={COLUMNS} class="p-2">
				<div class="max-w-3xl">{@render composer(selection, hunks[h])}</div>
			</td>
		</tr>
	{/if}
{/snippet}

{#snippet commentButton(line: number | null, h: number, at: number)}
	{#if canComment && line !== null}
		<button
			type="button"
			class={commentButtonClass}
			aria-label="Comment on line {line}"
			onpointerdown={(e) => press(e, h, at)}
			onclick={(e) => {
				if (e.detail === 0) onselect(linesTo(h, at, e.shiftKey));
			}}
		>
			<span
				class="absolute top-0.5 right-1 hidden size-4 place-items-center rounded-[5px] bg-primary text-primary-foreground pointer-fine:group-hover/line:grid"
				><Plus class="size-3 stroke-[2.5]" /></span
			>
		</button>
	{/if}
{/snippet}

{#snippet splitHalf(cell: LineAt | null, h: number, side: 'old' | 'new')}
	{#if cell}
		{@const look = DIFF_LINE_LOOK[cell.line.kind]}
		{@const number = side === 'old' ? cell.line.oldLine : cell.line.newLine}
		{@const diffSide = side === 'old' ? 'L' : 'R'}
		<td
			id={numberCellId(number, diffSide)}
			class={cn(
				DIFF_CELL.number,
				isPickedHalf(cell.line, h, cell.at) || isTargetLine(number, diffSide)
					? MARKED_NUMBER_TONE
					: look.number
			)}>{number}</td
		>
		<td
			class={cn('group/line relative', codeCell, look.code)}
			onpointerenter={() => dragOver(cell.line, h, cell.at)}
			>{@render commentButton(number, h, cell.at)}{@render code(cell.line, h, cell.at)}</td
		>
	{:else}
		<td class="bg-muted/40"></td>
		<td class="bg-muted/40"></td>
	{/if}
{/snippet}

{#snippet unifiedRow(line: DiffLine, h: number, at: number)}
	{@const look = DIFF_LINE_LOOK[line.kind]}
	{@const marked =
		isPicked(h, at) || isTargetLine(line.oldLine, 'L') || isTargetLine(line.newLine, 'R')}
	{@const numberCell = cn(DIFF_CELL.number, marked ? MARKED_NUMBER_TONE : look.number)}
	<tr class="group/line" onpointerenter={() => dragOver(line, h, at)}>
		<td id={numberCellId(line.oldLine, 'L')} class={numberCell}>{line.oldLine}</td>
		<td id={numberCellId(line.newLine, 'R')} class={cn('relative', numberCell)}
			>{line.newLine}{@render commentButton(line.newLine ?? line.oldLine, h, at)}</td
		>
		<td class={cn(DIFF_CELL.sign, look.code)}>{look.sign}</td>
		<td class={cn(codeCell, look.code)}>{@render code(line, h, at)}</td>
	</tr>
{/snippet}

<svelte:window onpointerup={release} onpointercancel={() => (pressed = null)} />

<section
	bind:this={section}
	id={fileAnchor(file.filename)}
	class="scroll-mt-(--file-top) contain-content"
	aria-label={file.filename}
>
	<Disclosure
		bind:open={() => !folded, ontoggle}
		label={file.filename}
		class={cn(
			'intent-scope sticky top-(--file-top) z-10 border-y border-hairline bg-[color-mix(in_oklab,var(--muted)_50%,var(--background))] max-sm:px-4 sm:rounded-t-xl sm:border-x sm:shadow-[0_-9px_var(--background),0_-24px_var(--background)]',
			folded && 'sm:rounded-b-xl'
		)}
	>
		{#snippet header()}
			<FilePath path={file.filename} from={file.previous_filename} />
			<span class="-ml-1.5 flex shrink-0 items-center on-intent max-sm:hidden">
				<CopyButton text={file.filename} label="Copy the path" />
				{#if file.blob_url}
					<IconButton
						icon={ExternalLink}
						label="Open on GitHub"
						size="icon-xs"
						href={file.blob_url}
						target="_blank"
						rel="noreferrer"
					/>
				{/if}
			</span>
			<span class="ml-auto flex shrink-0 items-center gap-3 text-xs">
				{#if viewedState === 'DISMISSED'}
					<Fact label="Changed" tone="warn" tip="Changed since you viewed it" />
				{/if}
				{#if foldedBecause}<Fact label={foldedBecause} tone="muted" />{/if}
				{#if status}<Fact {...status} />{/if}
				{#if threads.length}
					<Fact
						icon={MessageSquare}
						label={String(openThreadCount || threads.length)}
						tone={openThreadCount ? 'new' : 'muted'}
						tip="{openThreadCount} open of {threads.length} review threads"
					/>
				{/if}
				<DiffStat additions={file.additions} deletions={file.deletions} class="max-sm:hidden" />
			</span>
		{/snippet}
		{#snippet controls()}
			<label
				class="flex cursor-pointer items-center gap-1.5 px-1.5 text-xs text-muted-foreground hover:text-foreground"
			>
				<Checkbox checked={viewedState === 'VIEWED'} onCheckedChange={onviewed} />Viewed
			</label>
		{/snippet}

		<div class="overflow-clip border-b border-hairline bg-panel sm:rounded-b-xl sm:border-x">
			{#if !file.patch}
				<p class="px-3 py-2.5 text-ui text-muted-foreground">
					GitHub shows no diff for this file: it is binary, too large, or only renamed.
				</p>
			{:else}
				{#if placed.atTop.length}
					<div class="border-b border-hairline p-2">{@render conversations(placed.atTop)}</div>
				{/if}
				<table
					style:--number-width={numberWidth}
					class="w-full table-fixed border-collapse font-mono text-xs leading-5"
				>
					<colgroup>
						<col class="w-(--number-width)" />
						{#if split}<col />{/if}
						<col class="w-(--number-width)" />
						{#if !split}<col class="w-4" />{/if}
						<col />
					</colgroup>
					{#each hunks as hunk, h (h)}
						<tbody>
							{@render hunkStart(hunk, h)}
							{#if split}
								{#each splitRows(hunk) as { left, right }, r (r)}
									<tr>
										{@render splitHalf(left, h, 'old')}
										{@render splitHalf(right, h, 'new')}
									</tr>
									{@render belowLines(h, [left, right])}
								{/each}
							{:else}
								{#each hunk.lines as line, at (at)}
									{@render unifiedRow(line, h, at)}
									{@render belowLines(h, [{ line, at }])}
								{/each}
							{/if}
						</tbody>
					{/each}
					{@render fileEnd()}
				</table>
			{/if}
		</div>
	</Disclosure>
</section>
