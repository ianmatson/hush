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
		splitPath,
		splitRows,
		type DiffHunk,
		type DiffLine,
		type DiffLineTarget,
		type DiffLineSide,
		type DiffLineKind,
		type FileViewedState,
		type FoldReason,
		type PullFile,
		type PullFileStatus,
		type ReviewThread as ReviewThreadData
	} from '$lib/shared/diff';
	import { untrack, type Snippet } from 'svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { cn } from '$lib/utils';
	import { fileLinesQuery, queryClient } from '$lib/queries';
	import { highlightHunks } from '$lib/highlight';
	import { DIFF_LINE_PREFIX, DIFF_NUMBER_TONE, DIFF_ROW_TONE } from '$lib/diff-tones';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronsDown from '@lucide/svelte/icons/chevrons-down';
	import ChevronsUp from '@lucide/svelte/icons/chevrons-up';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import Copy from '@lucide/svelte/icons/copy';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import ReviewThread from './review-thread.svelte';
	import Tip from './tip.svelte';

	let {
		repo,
		number,
		file,
		folded,
		foldReason,
		current,
		viewedState,
		split,
		threads,
		ontoggle,
		onviewed,
		onthreadschanged,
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
		current: boolean;
		viewedState: FileViewedState | undefined;
		split: boolean;
		threads: ReviewThreadData[];
		ontoggle: () => void;
		onviewed: () => void;
		onthreadschanged: () => Promise<unknown>;
		selection: { hunk: number; from: number; to: number } | null;
		targetLine: DiffLineTarget | null;
		targetThread: string | null;
		canComment: boolean;
		onselect: (hunk: number, at: number, extend: boolean) => void;
		composer: Snippet;
	} = $props();

	let dragging = $state<number | null>(null);
	const isSelected = (h: number, at: number) =>
		!!selection &&
		selection.hunk === h &&
		at >= Math.min(selection.from, selection.to) &&
		at <= Math.max(selection.from, selection.to);
	const composerAfter = (h: number, ats: (number | undefined)[]) =>
		!!selection && selection.hunk === h && ats.includes(Math.max(selection.from, selection.to));
	function startSelect(e: PointerEvent, h: number, at: number) {
		if (e.button !== 0) return;
		e.preventDefault();
		dragging = h;
		onselect(h, at, e.shiftKey);
	}
	function dragSelect(h: number, at: number) {
		if (dragging === h) onselect(h, at, true);
	}

	const FOLD_MS = 220;
	const hunks = $derived(file.patch ? parsePatch(file.patch) : []);
	const foldMotion = $derived({
		duration: prefersReducedMotion.current ? 0 : FOLD_MS,
		easing: cubicOut
	});
	const path = $derived(splitPath(file.filename));
	const placed = $derived(placeThreads(threads, hunks));
	const numberCellId = (value: number | null, side: DiffLineSide) =>
		value === null ? undefined : lineElementId(file.filename, { side, line: value });
	const isTargetLine = (value: number | null, side: DiffLineSide) =>
		!!targetLine && targetLine.side === side && targetLine.line === value;
	const MARKED_NUMBER_TONE = 'bg-signal-review/25 text-foreground';
	const THREAD_MAX_WIDTH_PX = 768;
	const THREAD_INSET_PX = 16;
	let visibleWidth = $state(THREAD_MAX_WIDTH_PX + THREAD_INSET_PX);
	const openThreadCount = $derived(threads.filter((t) => !t.resolved).length);
	function threadsAt(lines: (DiffLine | undefined)[]): ReviewThreadData[] {
		const anchors = new Set(lines.flatMap((line) => (line ? lineAnchors(line) : [])));
		return [...anchors].flatMap((anchor) => placed.atLine.get(anchor) ?? []);
	}
	const language = $derived(languageForPath(file.filename));

	let highlighted = $state.raw<{
		hunks: DiffHunk[];
		tokens: HighlightedToken[][][] | null;
	} | null>(null);
	const tokens = $derived(highlighted?.hunks === hunks ? highlighted.tokens : null);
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
	const revealKey = $derived(
		`${file.sha}\n${hunks.map((hunk) => `${hunk.oldStart},${hunk.newStart}`).join(' ')}`
	);
	const reveals = $derived(revealsByFile.get(revealKey) ?? NO_REVEALS);
	const linesQuery = $derived(fileLinesQuery(repo, number, file.sha ?? ''));
	const linesQ = createQuery(() => ({ ...linesQuery, enabled: expandable && reveals.length > 0 }));
	const fileLines = $derived(linesQ.data ?? null);
	const gaps = $derived(hunkGaps(hunks, fileLines ? fileLines.length : null));
	const shownGapLines = $derived(
		gaps.map((gap, g) => revealedGapLines(gap, reveals[g], fileLines ?? []))
	);
	const hiddenBefore = (g: number) => (expandable ? hiddenInGap(gaps[g], reveals[g]) : 0);
	const fullyRevealed = (g: number) => !!gaps[g].count && hiddenBefore(g) === 0;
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

	async function copyPath() {
		await navigator.clipboard.writeText(file.filename);
		toast.success('Path copied', { description: file.filename });
	}

	const STATUS_LABEL: Partial<Record<PullFileStatus, { label: string; tone: string }>> = {
		added: { label: 'Added', tone: 'text-signal-merge' },
		removed: { label: 'Deleted', tone: 'text-signal-fail' },
		renamed: { label: 'Renamed', tone: 'text-signal-reply' },
		copied: { label: 'Copied', tone: 'text-signal-reply' }
	};
	const FOLD_NOTE: Record<Exclude<FoldReason, null>, string> = {
		generated: 'A lock file or generated file.',
		large: 'A large diff.',
		deleted: 'A deleted file.',
		viewed: 'You viewed this file.'
	};
	const status = $derived(STATUS_LABEL[file.status]);
	const hunkHeader = (hunk: (typeof hunks)[number]) =>
		`@@ −${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@ ${hunk.section}`;
</script>

{#snippet tokensOrText(
	lineTokens: HighlightedToken[] | undefined,
	text: string
)}{#if lineTokens?.length}{#each lineTokens as token, k (k)}<span
				style:color={token.color}
				class={token.italic ? 'italic' : undefined}>{token.content}</span
			>{/each}{:else}{text}{/if}{/snippet}

{#snippet code(line: DiffLine, h: number, l: number)}{@render tokensOrText(
		tokens?.[h]?.[l],
		line.text
	)}{/snippet}

{#snippet revealedCode(line: DiffLine)}{@render tokensOrText(
		fileTokens?.[(line.newLine ?? 0) - 1],
		line.text
	)}{/snippet}

{#snippet expandButton(g: number, from: ExpandFrom, label: string)}
	<Tip text={label}>
		{#snippet children(props)}
			<button
				{...props}
				type="button"
				class="flex h-5 w-full items-center justify-center text-muted-foreground hover:bg-signal-reply/20 hover:text-foreground disabled:opacity-60"
				aria-label={label}
				disabled={!!expanding}
				onclick={() => expand(g, from)}
			>
				{#if expanding === expandKey(g, from)}
					<LoaderCircle class="size-3.5 animate-spin" />
				{:else if from === 'top'}
					<ChevronsDown class="size-3.5" />
				{:else if from === 'bottom'}
					<ChevronsUp class="size-3.5" />
				{:else}
					<ChevronsUpDown class="size-3.5" />
				{/if}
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
			{@render expandButton(g, 'all', `Show ${hidden} hidden ${hidden === 1 ? 'line' : 'lines'}`)}
		{:else}
			{#if !first}{@render expandButton(g, 'top', `Show ${EXPAND_STEP} more lines below`)}{/if}
			{#if !last}{@render expandButton(g, 'bottom', `Show ${EXPAND_STEP} more lines above`)}{/if}
		{/if}
	{/if}
{/snippet}

{#snippet revealedRows(lines: DiffLine[])}
	{#each lines as line (line.newLine)}
		{#if split}
			<tr>
				<td
					id={numberCellId(line.oldLine, 'L')}
					class="px-2 text-right align-top text-muted-foreground tabular-nums select-none"
					>{line.oldLine}</td
				>
				<td class="pr-3 align-top break-all whitespace-pre-wrap">{@render revealedCode(line)}</td>
				<td
					id={numberCellId(line.newLine, 'R')}
					class="px-2 text-right align-top text-muted-foreground tabular-nums select-none"
					>{line.newLine}</td
				>
				<td class="pr-3 align-top break-all whitespace-pre-wrap">{@render revealedCode(line)}</td>
			</tr>
		{:else}
			<tr>
				<td
					id={numberCellId(line.oldLine, 'L')}
					class="w-px px-2 text-right text-muted-foreground tabular-nums select-none"
					>{line.oldLine}</td
				>
				<td
					id={numberCellId(line.newLine, 'R')}
					class="w-px px-2 text-right text-muted-foreground tabular-nums select-none"
					>{line.newLine}</td
				>
				<td class="pr-4 whitespace-pre"
					><span class="inline-block w-4 text-center select-none"> </span>{@render revealedCode(
						line
					)}</td
				>
			</tr>
		{/if}
	{/each}
{/snippet}

{#snippet hunkStart(hunk: DiffHunk, g: number)}
	{@render revealedRows(shownGapLines[g].top)}
	{#if !fullyRevealed(g)}
		<tr class="bg-signal-reply/8 text-muted-foreground">
			<td colspan={split ? 1 : 2} class="p-0 align-top">{@render expandButtons(g)}</td>
			<td colspan={split ? 3 : 1} class={cn('px-2 py-0.5 whitespace-pre', split && 'truncate')}
				>{hunkHeader(hunk)}</td
			>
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
				<tr class="bg-signal-reply/8 text-muted-foreground">
					<td colspan={split ? 1 : 2} class="p-0 align-top">{@render expandButtons(g)}</td>
					<td colspan={split ? 3 : 1}></td>
				</tr>
			{/if}
		</tbody>
	{/if}
{/snippet}

{#snippet threadRow(lineThreads: ReviewThreadData[], columns: number)}
	{#if lineThreads.length}
		<tr>
			<td colspan={columns} class="px-2">
				<div
					class="sticky left-2"
					style:max-width="{Math.min(THREAD_MAX_WIDTH_PX, visibleWidth - THREAD_INSET_PX)}px"
				>
					{#each lineThreads as thread (thread.id)}
						<ReviewThread
							{thread}
							onchanged={onthreadschanged}
							highlighted={thread.id === targetThread}
						/>
					{/each}
				</div>
			</td>
		</tr>
	{/if}
{/snippet}

{#snippet lineNumber(value: number | null, h: number, at: number, kind: DiffLineKind)}
	{#if canComment && value !== null && kind !== 'note'}<button
			type="button"
			class="w-full cursor-pointer text-right tabular-nums hover:text-foreground"
			aria-label="Comment on line {value}"
			onpointerdown={(e) => startSelect(e, h, at)}
			onpointerenter={() => dragSelect(h, at)}
			onclick={(e) => {
				if (e.detail === 0) onselect(h, at, e.shiftKey);
			}}>{value}</button
		>{:else}{value ?? ''}{/if}
{/snippet}

{#snippet composerRow(columns: number)}
	<tr>
		<td colspan={columns} class="px-2">
			<div
				class="sticky left-2"
				style:max-width="{Math.min(THREAD_MAX_WIDTH_PX, visibleWidth - THREAD_INSET_PX)}px"
			>
				{@render composer()}
			</div>
		</td>
	</tr>
{/snippet}

{#snippet splitHalf(cell: { line: DiffLine; at: number } | null, h: number, side: 'old' | 'new')}
	{#if cell}
		{@const tone = cell.line.kind === 'context' ? '' : DIFF_ROW_TONE[cell.line.kind]}
		{@const number = side === 'old' ? cell.line.oldLine : cell.line.newLine}
		{@const diffSide = side === 'old' ? 'L' : 'R'}
		<td
			id={numberCellId(number, diffSide)}
			class={cn(
				'px-2 text-right align-top text-muted-foreground tabular-nums select-none',
				isSelected(h, cell.at) || isTargetLine(number, diffSide)
					? MARKED_NUMBER_TONE
					: cell.line.kind === 'context'
						? ''
						: DIFF_NUMBER_TONE[cell.line.kind]
			)}>{@render lineNumber(number, h, cell.at, cell.line.kind)}</td
		>
		<td class={cn('pr-3 align-top break-all whitespace-pre-wrap', tone)}
			>{@render code(cell.line, h, cell.at)}</td
		>
	{:else}
		<td class="bg-muted/40"></td>
		<td class="bg-muted/40"></td>
	{/if}
{/snippet}

<svelte:window onpointerup={() => (dragging = null)} />

<section
	bind:this={section}
	id={fileAnchor(file.filename)}
	class={cn(
		'scroll-mt-28 rounded-lg border [contain-intrinsic-size:auto_20rem] [content-visibility:auto]',
		current && 'ring-1 ring-ring/40'
	)}
	aria-label={file.filename}
>
	<header
		class={cn(
			'flex min-w-0 items-center gap-2 bg-muted/40 px-2 py-1.5 text-xs',
			folded ? 'rounded-lg' : 'rounded-t-lg border-b'
		)}
	>
		<button
			type="button"
			class="flex min-w-0 flex-1 items-center gap-1.5 text-left"
			aria-expanded={!folded}
			onclick={ontoggle}
		>
			<ChevronRight class={cn('size-3.5 shrink-0 transition-transform', !folded && 'rotate-90')} />
			<Tip focusable={false} onlyWhenTruncated text={file.filename}>
				{#snippet children(props)}
					<span {...props} class="flex min-w-0 font-mono">
						<span class="min-w-0 truncate text-muted-foreground"
							>{#if file.previous_filename}{file.previous_filename} →
							{/if}{path.directory}</span
						><span class="max-w-full shrink-0 truncate font-medium text-foreground"
							>{path.name}</span
						>
					</span>
				{/snippet}
			</Tip>
		</button>
		<Tip text="Copy the path">
			{#snippet children(props)}
				<button
					{...props}
					type="button"
					class="shrink-0 text-muted-foreground hover:text-foreground"
					aria-label="Copy the path of {file.filename}"
					onclick={copyPath}><Copy class="size-3.5" /></button
				>
			{/snippet}
		</Tip>
		{#if threads.length}
			<Tip focusable={false} text="{openThreadCount} open of {threads.length} review threads">
				{#snippet children(props)}
					<span
						{...props}
						class={cn(
							'flex shrink-0 items-center gap-1 tabular-nums',
							openThreadCount ? 'text-signal-reply' : 'text-muted-foreground'
						)}><MessageSquare class="size-3.5" />{openThreadCount || threads.length}</span
					>
				{/snippet}
			</Tip>
		{/if}
		{#if status}<span class={cn('shrink-0', status.tone)}>{status.label}</span>{/if}
		<span class="shrink-0 text-signal-merge tabular-nums">+{file.additions}</span>
		<span class="shrink-0 text-signal-fail tabular-nums">−{file.deletions}</span>
		{#if viewedState === 'DISMISSED'}
			<span class="shrink-0 text-signal-warn"
				><span class="hidden sm:inline">Changed since you viewed it</span><span class="sm:hidden"
					>Changed</span
				></span
			>
		{/if}
		<label class="flex shrink-0 cursor-pointer items-center gap-1.5 text-muted-foreground">
			<Checkbox
				checked={viewedState === 'VIEWED'}
				onCheckedChange={onviewed}
				aria-label="Viewed: {file.filename}"
			/>
			<span class="hidden sm:inline">Viewed</span>
		</label>
		{#if file.blob_url}
			<a
				href={file.blob_url}
				target="_blank"
				rel="noreferrer"
				class="shrink-0 text-muted-foreground hover:text-foreground"
				aria-label="Open {file.filename} on GitHub"><ExternalLink class="size-3.5" /></a
			>
		{/if}
	</header>

	{#if folded}
		{#if foldReason}
			<p class="px-3 py-2 text-xs text-muted-foreground" transition:slide={foldMotion}>
				{FOLD_NOTE[foldReason]}
				<button type="button" class="underline underline-offset-2" onclick={ontoggle}
					>Show the diff</button
				>
			</p>
		{/if}
	{:else}
		<div transition:slide={foldMotion}>
			{#if !file.patch}
				<p class="px-3 py-2 text-xs text-muted-foreground">
					GitHub shows no diff for this file: it is binary, too large, or only renamed.
					{#if file.blob_url}<a
							class="underline underline-offset-2"
							href={file.blob_url}
							target="_blank"
							rel="noreferrer">Open it on GitHub</a
						>{/if}
				</p>
			{:else}
				{#if placed.atTop.length}
					<div class="border-b px-2">
						{#each placed.atTop as thread (thread.id)}
							<ReviewThread
								{thread}
								onchanged={onthreadschanged}
								highlighted={thread.id === targetThread}
							/>
						{/each}
					</div>
				{/if}
				{#if split}
					<table class="w-full table-fixed border-collapse font-mono text-xs leading-5">
						<colgroup>
							<col class="w-14" />
							<col />
							<col class="w-14" />
							<col />
						</colgroup>
						{#each hunks as hunk, h (h)}
							<tbody>
								{@render hunkStart(hunk, h)}
								{#each splitRows(hunk) as row, r (r)}
									<tr>
										{@render splitHalf(row.left, h, 'old')}
										{@render splitHalf(row.right, h, 'new')}
									</tr>
									{@render threadRow(threadsAt([row.left?.line, row.right?.line]), 4)}
									{#if composerAfter(h, [row.left?.at, row.right?.at])}
										{@render composerRow(4)}
									{/if}
								{/each}
							</tbody>
						{/each}
						{@render fileEnd()}
					</table>
				{:else}
					<div class="overflow-x-auto" bind:clientWidth={visibleWidth}>
						<table class="w-full border-collapse font-mono text-xs leading-5">
							{#each hunks as hunk, h (h)}
								<tbody>
									{@render hunkStart(hunk, h)}
									{#each hunk.lines as line, l (l)}
										{@const marked =
											isSelected(h, l) ||
											isTargetLine(line.oldLine, 'L') ||
											isTargetLine(line.newLine, 'R')}
										<tr class={DIFF_ROW_TONE[line.kind]}>
											<td
												id={numberCellId(line.oldLine, 'L')}
												class={cn(
													'w-px px-2 text-right text-muted-foreground tabular-nums select-none',
													marked ? MARKED_NUMBER_TONE : DIFF_NUMBER_TONE[line.kind]
												)}
												>{@render lineNumber(
													line.kind === 'del' ? line.oldLine : null,
													h,
													l,
													line.kind
												)}{#if line.kind !== 'del'}{line.oldLine ?? ''}{/if}</td
											>
											<td
												id={numberCellId(line.newLine, 'R')}
												class={cn(
													'w-px px-2 text-right text-muted-foreground tabular-nums select-none',
													marked ? MARKED_NUMBER_TONE : DIFF_NUMBER_TONE[line.kind]
												)}>{@render lineNumber(line.newLine, h, l, line.kind)}</td
											>
											<td class="pr-4 whitespace-pre"
												><span
													class="inline-block w-4 text-center text-muted-foreground select-none"
													>{DIFF_LINE_PREFIX[line.kind]}</span
												>{@render code(line, h, l)}</td
											>
										</tr>
										{@render threadRow(threadsAt([line]), 3)}
										{#if composerAfter(h, [l])}
											{@render composerRow(3)}
										{/if}
									{/each}
								</tbody>
							{/each}
							{@render fileEnd()}
						</table>
					</div>
				{/if}
			{/if}
		</div>
	{/if}
</section>
