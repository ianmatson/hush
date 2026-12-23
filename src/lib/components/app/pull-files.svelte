<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { withProgress } from '$lib/progress-toast';
	import { api } from '$lib/api';
	import { moveDraft } from '$lib/drafts';
	import { followLineElement, followLines } from '$lib/follow-lines';
	import { ignoreKey, runCommand } from '$lib/keys.svelte';
	import {
		commitDiffQuery,
		keys,
		pullCommitsQuery,
		pullCompareQuery,
		pullFilesQuery,
		pullViewedQuery,
		queryClient,
		reviewThreadsQuery
	} from '$lib/queries';
	import { refreshItemDetails } from '$lib/peek-cache';
	import { ago } from '$lib/time';
	import { goto } from '$app/navigation';
	import {
		PULL_FILES_MAX_PAGES,
		PULL_FILES_PER_PAGE,
		buildFileTree,
		commentTarget,
		selectedNewText,
		type CommentTarget,
		comparesOnlyNewCommits,
		fileAnchor,
		lineElementId,
		filesInTreeOrder,
		foldedByDefault,
		parsePatch,
		rangeSinceReview,
		threadElementId,
		threadsByPath,
		type DiffHunk,
		type DiffLineTarget,
		type LineRange,
		type ReviewRange,
		type PullFile,
		type ReviewThread,
		type ViewedFiles
	} from '$lib/shared/diff';
	import {
		gitHubDiffFileHash,
		parseGitHubDiffAnchor,
		parseReviewCommentAnchor,
		threadOfReviewComment,
		type GitHubDiffAnchor
	} from '$lib/shared/in-app-links';
	import { subjectKey } from '$lib/shared/subject';
	import { counted } from '$lib/shared/text';
	import { keepInPlace } from '$lib/scroll-anchor';
	import { wideScreen } from '$lib/viewport';
	import { Button } from '$lib/components/ui/button';
	import { Segmented } from '$lib/components/ui/segmented';
	import * as Select from '$lib/components/ui/select';
	import { Sheet } from '$lib/components/ui/sheet';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import CloudAlert from '@lucide/svelte/icons/cloud-alert';
	import Columns2 from '@lucide/svelte/icons/columns-2';
	import FolderTree from '@lucide/svelte/icons/folder-tree';
	import Rows2 from '@lucide/svelte/icons/rows-2';
	import DiffFile from './diff-file.svelte';
	import DiffStat from './diff-stat.svelte';
	import EmptyState from './empty-state.svelte';
	import FileTree from './file-tree.svelte';
	import IconButton from './icon-button.svelte';
	import LineCommentBox from './line-comment-box.svelte';
	import Notice from './notice.svelte';
	import ProgressRing from './progress-ring.svelte';
	import RetryButton from './retry-button.svelte';

	let {
		repo,
		number,
		title,
		pullRequestId,
		base,
		head,
		lastReview,
		canComment,
		changedFiles,
		additions,
		deletions
	}: {
		repo: string;
		number: number;
		title: string;
		pullRequestId: string;
		base: string;
		head: string;
		lastReview: { oid: string; at: string } | null;
		canComment: boolean;
		changedFiles: number;
		additions: number;
		deletions: number;
	} = $props();

	const MAX_LISTED_FILES = PULL_FILES_PER_PAGE * PULL_FILES_MAX_PAGES;
	const LAYOUT_KEY = 'hush:diff-layout';
	type Layout = 'unified' | 'split';
	const LAYOUTS = [
		{ value: 'unified', label: 'Unified', icon: Rows2 },
		{ value: 'split', label: 'Split', icon: Columns2 }
	] as const;

	const savedLayout = () =>
		browser && localStorage.getItem(LAYOUT_KEY) === 'split' ? 'split' : 'unified';
	let layout = $state<Layout>(savedLayout());
	const split = $derived(layout === 'split' && wideScreen.current);
	function setLayout(next: Layout) {
		const place = placeInView();
		void keepInPlace(
			() => place && document.getElementById(place.id),
			() => (layout = next)
		);
		localStorage.setItem(LAYOUT_KEY, next);
	}
	const SINCE_PARAM = 'since';
	const SINCE_REVIEW = 'review';
	type Shown = 'all' | typeof SINCE_REVIEW;
	const replacing = { replaceState: true, noScroll: true, keepFocus: true };

	const reviewBase = $derived(lastReview && lastReview.oid !== head ? lastReview : null);
	const sinceReview = $derived(
		!!reviewBase && page.url.searchParams.get(SINCE_PARAM) === SINCE_REVIEW
	);
	function rangeHref(onlySinceReview: boolean) {
		const url = new URL(page.url);
		if (onlySinceReview) url.searchParams.set(SINCE_PARAM, SINCE_REVIEW);
		else url.searchParams.delete(SINCE_PARAM);
		url.hash = '';
		return url.pathname + url.search;
	}

	const COMMIT_PARAM = 'commit';

	const allQ = createQuery(() => pullFilesQuery(repo, number, { base, head, changedFiles }));
	const commitsQ = createQuery(() => ({
		...pullCommitsQuery(repo, number, head),
		enabled: sinceReview
	}));
	const range = $derived<ReviewRange | null>(
		sinceReview && reviewBase && commitsQ.data
			? rangeSinceReview(commitsQ.data.commits, reviewBase.oid)
			: null
	);
	const compareQ = createQuery(() => ({
		...pullCompareQuery(repo, number, reviewBase?.oid ?? '', head),
		enabled: range?.kind === 'combined'
	}));
	const pickedCommit = $derived.by(() => {
		if (range?.kind !== 'by-commit') return null;
		const wanted = page.url.searchParams.get(COMMIT_PARAM);
		return range.commits.find((c) => c.oid === wanted) ?? range.commits[0] ?? null;
	});
	const commitQ = createQuery(() => ({
		...commitDiffQuery(repo, number, pickedCommit?.oid ?? ''),
		enabled: !!pickedCommit
	}));

	const historyRewritten = $derived(
		sinceReview &&
			(commitsQ.isError ||
				range?.kind === 'reviewed-commit-missing' ||
				compareQ.isError ||
				(!!compareQ.data && !comparesOnlyNewCommits(compareQ.data.status)))
	);
	const showingCombined = $derived(
		range?.kind === 'combined' && !historyRewritten && !!compareQ.data
	);
	const showingCommit = $derived(range?.kind === 'by-commit' && !historyRewritten);
	const showingSinceReview = $derived(showingCombined || showingCommit);
	const q = $derived(
		!sinceReview || historyRewritten || range?.kind === 'all'
			? allQ
			: range?.kind === 'by-commit'
				? range.commits.length
					? commitQ
					: allQ
				: range?.kind === 'combined'
					? compareQ
					: commitsQ
	);
	const shownFiles = $derived<PullFile[]>(
		showingCombined
			? (compareQ.data?.files ?? [])
			: showingCommit
				? (commitQ.data?.files ?? [])
				: (allQ.data?.files ?? [])
	);
	const sumOf = (pick: (f: PullFile) => number) => shownFiles.reduce((sum, f) => sum + pick(f), 0);
	const shownAdditions = $derived(showingSinceReview ? sumOf((f) => f.additions) : additions);
	const shownDeletions = $derived(showingSinceReview ? sumOf((f) => f.deletions) : deletions);
	const shownFileCount = $derived(showingSinceReview ? shownFiles.length : changedFiles);

	function commitHref(oid: string) {
		const url = new URL(page.url);
		url.searchParams.set(COMMIT_PARAM, oid);
		url.hash = '';
		return url.pathname + url.search;
	}

	const threadsQ = createQuery(() => reviewThreadsQuery(repo, number));
	const NO_THREADS: ReviewThread[] = [];
	const threadsOfFile = $derived(
		showingSinceReview
			? new Map<string, ReviewThread[]>()
			: threadsByPath(threadsQ.data?.threads ?? [])
	);
	const fileThreads = (file: PullFile) => threadsOfFile.get(file.filename) ?? NO_THREADS;
	const openThreadsOf = (file: PullFile) => fileThreads(file).filter((t) => !t.resolved).length;
	const refreshThreads = () =>
		queryClient.refetchQueries({ queryKey: keys.reviewThreads(repo, number) });

	const pendingReview = $derived(threadsQ.data?.pendingReview ?? null);
	const shownCommit = $derived(allQ.data?.head);
	const commentingAllowed = $derived(canComment && !showingSinceReview && !!shownCommit);

	type Selection = LineRange & { file: PullFile };
	let selection = $state.raw<Selection | null>(null);
	const sameDiff = (a: PullFile, b: PullFile) => a.filename === b.filename && a.patch === b.patch;
	const selectionIn = (file: PullFile) =>
		commentingAllowed && selection && sameDiff(selection.file, file) ? selection : null;

	function selectionDetails(file: PullFile, hunk: DiffHunk, { from, to }: LineRange) {
		const target = commentTarget(file.filename, hunk, from, to);
		const firstPicked = commentTarget(file.filename, hunk, from, from);
		if (!target || !firstPicked) return null;
		const lines = target.startLine
			? `lines ${target.startLine}–${target.line}`
			: `line ${target.line}`;
		const side = target.side === 'LEFT' ? ' (old)' : '';
		return {
			target,
			label: `${file.filename}, ${lines}${side}`,
			firstLine: target.startLine ?? target.line,
			selectedText: selectedNewText(hunk, from, to),
			draftKey: `${subjectKey(repo, number)}:${file.filename}:${firstPicked.side}:${firstPicked.line}`
		};
	}

	$effect(() => {
		const picked = selection;
		const file = picked && allQ.data?.files.find((f) => f.filename === picked.file.filename);
		if (file && !sameDiff(file, picked.file)) untrack(() => followInto(file, picked));
	});

	const draftKeyOf = ({ file, ...lines }: Selection) =>
		selectionDetails(file, parsePatch(file.patch ?? '')[lines.hunk], lines)?.draftKey;

	function followInto(file: PullFile, picked: Selection) {
		const lines = followLines(picked.file.patch ?? '', file.patch ?? '', picked);
		if (!lines) return;
		const followed = { file, ...lines };
		const from = draftKeyOf(picked);
		const to = draftKeyOf(followed);
		if (from && to) moveDraft(from, to);
		selection = followed;
	}

	async function addComment(target: CommentTarget, body: string, single: boolean) {
		const submitted = selection;
		const add = async () => {
			await api.addLineComment(
				{ repo, number, pullRequestId, commitOid: shownCommit ?? '' },
				target,
				body,
				single
			);
			if (selection === submitted) selection = null;
			await refreshThreads();
		};
		const added = await (single
			? withProgress('Posting comment…', 'Comment posted', add)
			: withProgress('Adding to your review…', 'Added to your review', add));
		if (!added) void refreshItemDetails(repo, number);
		return added;
	}

	const viewedQ = createQuery(() => pullViewedQuery(repo, number));
	const viewed = $derived<ViewedFiles>(viewedQ.data?.viewed ?? {});
	const isViewed = (file: PullFile) => viewed[file.filename] === 'VIEWED';
	const viewedCount = $derived(shownFiles.filter(isViewed).length);
	const viewedShare = $derived(viewedCount / (shownFiles.length || 1));

	function setViewedEntry(filename: string, state: ViewedFiles[string] | undefined) {
		queryClient.setQueryData<{ viewed: ViewedFiles }>(keys.pullViewed(repo, number), (old) => {
			const next = { ...old?.viewed };
			if (state === undefined) delete next[filename];
			else next[filename] = state;
			return { ...old, viewed: next };
		});
	}

	async function toggleViewed(file: PullFile) {
		const name = file.filename;
		const viewedBefore = viewed[name];
		const foldBefore = foldChoices.get(name);
		const nowViewed = !isViewed(file);
		setViewedEntry(name, nowViewed ? 'VIEWED' : undefined);
		setFolded(file, nowViewed);
		try {
			await api.setFileViewed(pullRequestId, name, nowViewed);
		} catch (err) {
			setViewedEntry(name, viewedBefore);
			if (foldBefore === undefined) foldChoices.delete(name);
			else foldChoices.set(name, foldBefore);
			toast.error((err as Error).message, { description: file.filename });
		}
	}

	const fileTree = $derived(buildFileTree(shownFiles));
	const files = $derived(filesInTreeOrder(fileTree));

	const foldChoices = new SvelteMap<string, boolean>();
	const foldReason = (file: PullFile) =>
		isViewed(file) ? 'viewed' : foldedByDefault(file, files.length === 1);
	const isFolded = (file: PullFile) => foldChoices.get(file.filename) ?? !!foldReason(file);
	const allFolded = $derived(files.length > 0 && files.every(isFolded));

	function setFolded(file: PullFile, folded: boolean) {
		const element = document.getElementById(fileAnchor(file.filename));
		const startsAboveView = !!element && element.getBoundingClientRect().top < 0;
		if (folded && startsAboveView) element.scrollIntoView({ block: 'start', behavior: 'instant' });
		foldChoices.set(file.filename, folded);
	}

	const toggle = (file: PullFile) => setFolded(file, !isFolded(file));

	function toggleAll() {
		const folded = !allFolded;
		for (const file of files) foldChoices.set(file.filename, folded);
	}

	let cursor = $state(-1);
	const currentFile = $derived(files[Math.max(cursor, 0)]);
	let treeOpen = $state(false);

	async function openFromTree(file: PullFile) {
		treeOpen = false;
		foldChoices.set(file.filename, false);
		await tick();
		await reveal(files.indexOf(file));
	}

	const SETTLE_MS = 300;
	const MOUNT_MARGIN = '1500px 0px';

	const mountedFiles = new SvelteSet<string>();
	const pinnedFiles = new SvelteSet<string>();
	const measuredHeights = new SvelteMap<string, string>();
	const heightKey = (file: PullFile) => `${file.filename}\n${isFolded(file)}\n${split}`;

	const keepsMounted = (filename: string) =>
		pinnedFiles.has(filename) || selection?.file.filename === filename;

	const fileObserver = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				const { filename } = (entry.target as HTMLElement).dataset;
				if (!filename) continue;
				if (entry.isIntersecting) {
					mountedFiles.add(filename);
					continue;
				}
				if (!mountedFiles.has(filename) || keepsMounted(filename)) continue;
				const file = files.find((f) => f.filename === filename);
				if (file) measuredHeights.set(heightKey(file), `${entry.boundingClientRect.height}px`);
				mountedFiles.delete(filename);
			}
		},
		{ rootMargin: MOUNT_MARGIN }
	);
	onDestroy(() => fileObserver.disconnect());

	function watchFile(element: HTMLElement) {
		const { filename } = element.dataset;
		if (!filename) return;
		const pin = () => pinnedFiles.add(filename);
		element.addEventListener('pointerdown', pin);
		element.addEventListener('focusin', pin);
		fileObserver.observe(element);
		return () => {
			element.removeEventListener('pointerdown', pin);
			element.removeEventListener('focusin', pin);
			fileObserver.unobserve(element);
		};
	}

	const CURRENT_FILE_OFFSET_PX = 80;
	const STICKY_FILE_HEADER_PX = 100;
	const LINE_OR_THREAD = `[data-filename] :is(td[id], [id^="${threadElementId('')}"])`;
	const PAGE_END_SLACK_PX = 2;
	let treeNav = $state<HTMLElement | null>(null);

	function fileInView(): number {
		const atPageEnd =
			window.innerHeight + window.scrollY >=
			document.documentElement.scrollHeight - PAGE_END_SLACK_PX;
		const line = atPageEnd ? window.innerHeight : CURRENT_FILE_OFFSET_PX;
		let current = 0;
		files.forEach((file, index) => {
			const top = document.getElementById(fileAnchor(file.filename))?.getBoundingClientRect().top;
			if (top !== undefined && top <= line) current = index;
		});
		return current;
	}

	function placeInView() {
		const places = [...document.querySelectorAll(LINE_OR_THREAD)];
		const place = places.find((p) => p.getBoundingClientRect().bottom > STICKY_FILE_HEADER_PX);
		const card = place?.closest<HTMLElement>('[data-filename]');
		return place && { id: place.id, filename: card?.dataset.filename };
	}

	let listedFiles: PullFile[] = [];
	$effect.pre(() => {
		void threadsOfFile;
		const listedBefore = listedFiles;
		listedFiles = files;
		untrack(() => holdPlace(listedBefore, files));
	});

	function holdPlace(before: PullFile[], after: PullFile[]) {
		const place = window.scrollY > 0 ? placeInView() : undefined;
		if (!place) return;
		const [old, now] = [before, after].map((list) =>
			list.find((file) => file.filename === place.filename)
		);
		const idNow = old && now ? followLineElement(place.id, old, now) : place.id;
		let id = place.id;
		void keepInPlace(
			() => document.getElementById(id),
			() => (id = idNow)
		);
	}

	$effect(() => {
		if (!files.length) return;
		let frame = 0;
		const follow = () => {
			frame = 0;
			if (!stopPinning) cursor = fileInView();
		};
		const onScroll = () => {
			if (!frame) frame = requestAnimationFrame(follow);
		};
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => {
			window.removeEventListener('scroll', onScroll);
			if (frame) cancelAnimationFrame(frame);
		};
	});

	$effect(() => {
		void cursor;
		const nav = treeNav;
		if (!nav) return;
		void tick().then(() => {
			const row = nav.querySelector<HTMLElement>('[aria-current="location"]');
			if (!row) return;
			const navBox = nav.getBoundingClientRect();
			const rowBox = row.getBoundingClientRect();
			if (rowBox.top < navBox.top || rowBox.bottom > navBox.bottom)
				nav.scrollTo({
					top: nav.scrollTop + rowBox.top - navBox.top - navBox.height / 2,
					behavior: 'smooth'
				});
		});
	});

	async function renderThrough(index: number) {
		const filename = files[index]?.filename;
		if (!filename || mountedFiles.has(filename)) return;
		mountedFiles.add(filename);
		await tick();
	}

	const PIN_STABLE_FRAMES = 8;
	const PIN_TIMEOUT_MS = 1500;
	const PIN_TOLERANCE_PX = 1;
	const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
	let navigation: AbortController | null = null;
	let stopPinning: (() => void) | null = null;

	onDestroy(() => navigation?.abort());

	function beginNavigation(): AbortSignal {
		navigation?.abort();
		const controller = new AbortController();
		navigation = controller;
		const cancel = () => controller.abort();
		for (const type of USER_SCROLL_EVENTS)
			window.addEventListener(type, cancel, { capture: true, signal: controller.signal });
		return controller.signal;
	}

	function pinToTop(elementId: string, signal: AbortSignal) {
		stopPinning?.();
		if (signal.aborted) return;
		const deadline = performance.now() + PIN_TIMEOUT_MS;
		let lastTop = Number.NaN;
		let stableFrames = 0;
		let frame = 0;
		const stop = () => {
			cancelAnimationFrame(frame);
			signal.removeEventListener('abort', stop);
			if (stopPinning === stop) stopPinning = null;
		};
		const step = (now: number) => {
			const element = document.getElementById(elementId);
			if (!element) return stop();
			const marginTop = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
			const top = element.getBoundingClientRect().top;
			stableFrames = Math.abs(top - lastTop) < PIN_TOLERANCE_PX ? stableFrames + 1 : 0;
			lastTop = top;
			const drift = top - marginTop;
			if (Math.abs(drift) > PIN_TOLERANCE_PX) window.scrollBy({ top: drift, behavior: 'instant' });
			if (stableFrames >= PIN_STABLE_FRAMES || now > deadline) return stop();
			frame = requestAnimationFrame(step);
		};
		signal.addEventListener('abort', stop);
		stopPinning = stop;
		frame = requestAnimationFrame(step);
	}

	async function reveal(index: number, signal = beginNavigation()) {
		const file = files[index];
		if (!file) return;
		cursor = index;
		await renderThrough(index);
		if (signal.aborted) return;
		const anchorId = fileAnchor(file.filename);
		document.getElementById(anchorId)?.scrollIntoView({ block: 'start', behavior: 'instant' });
		pinToTop(anchorId, signal);
	}

	let targetLine = $state<{ filename: string; line: DiffLineTarget } | null>(null);
	let targetThread = $state<string | null>(null);

	async function revealLine(index: number, line: DiffLineTarget, signal: AbortSignal) {
		await renderThrough(index);
		if (signal.aborted) return;
		const file = files[index];
		const row = file && document.getElementById(lineElementId(file.filename, line));
		if (!row) return reveal(index, signal);
		stopPinning?.();
		cursor = index;
		row.scrollIntoView({ block: 'center', behavior: 'instant' });
	}

	async function revealThread(index: number, threadId: string, signal: AbortSignal) {
		await renderThrough(index);
		if (signal.aborted) return;
		const element = document.getElementById(threadElementId(threadId));
		if (!element) return reveal(index, signal);
		stopPinning?.();
		cursor = index;
		element.scrollIntoView({ block: 'center', behavior: 'instant' });
	}

	function jumpTo(go: (signal: AbortSignal) => unknown) {
		const signal = beginNavigation();
		go(signal);
		const retry = setTimeout(() => go(signal), SETTLE_MS);
		signal.addEventListener('abort', () => clearTimeout(retry));
	}

	function openAt(hash: string, index: number, line: DiffLineTarget | null) {
		revealedHash = hash;
		const filename = files[index].filename;
		targetLine = line && { filename, line };
		targetThread = null;
		foldChoices.set(filename, false);
		void tick().then(() =>
			jumpTo((signal) => (line ? revealLine(index, line, signal) : reveal(index, signal)))
		);
	}

	function openThread(hash: string, thread: ReviewThread) {
		const index = files.findIndex((f) => f.filename === thread.path);
		if (index < 0) return;
		revealedHash = hash;
		targetLine = null;
		targetThread = thread.id;
		foldChoices.set(thread.path, false);
		void tick().then(() => jumpTo((signal) => revealThread(index, thread.id, signal)));
	}

	async function openGitHubDiffAnchor(hash: string, anchor: GitHubDiffAnchor) {
		const shown = files;
		const hashes = await Promise.all(shown.map((f) => gitHubDiffFileHash(f.filename)));
		const index = hashes.indexOf(anchor.fileHash);
		if (index < 0 || shown !== files || page.url.hash.slice(1) !== hash) return;
		openAt(hash, index, anchor.line);
	}

	let revealedHash = '';
	$effect(() => {
		const hash = page.url.hash.slice(1);
		if (!hash || hash === revealedHash || !files.length) return;
		const gitHubAnchor = parseGitHubDiffAnchor(hash);
		if (gitHubAnchor) {
			void openGitHubDiffAnchor(hash, gitHubAnchor);
			return;
		}
		const reviewCommentId = parseReviewCommentAnchor(hash);
		if (reviewCommentId) {
			const thread = threadOfReviewComment(threadsQ.data?.threads ?? [], reviewCommentId);
			if (thread) openThread(hash, thread);
			return;
		}
		const index = files.findIndex((f) => fileAnchor(f.filename) === hash);
		if (index >= 0) openAt(hash, index, null);
	});

	function onKey(e: KeyboardEvent) {
		if (ignoreKey(e) || !files.length) return;
		runCommand(e, ['page'], {
			'page.nextFile': () => reveal(Math.min(cursor + 1, files.length - 1)),
			'page.prevFile': () => reveal(Math.max(cursor - 1, 0)),
			'page.foldFile': () => toggle(currentFile),
			'page.splitView': () => wideScreen.current && setLayout(split ? 'unified' : 'split'),
			'page.viewFile': () => {
				const next = isViewed(currentFile) ? cursor : cursor + 1;
				void toggleViewed(currentFile);
				if (next < files.length) void reveal(next);
			}
		});
	}
</script>

<svelte:window onkeydown={onKey} />

{#snippet tree()}
	<FileTree
		nodes={fileTree}
		current={currentFile?.filename}
		{viewed}
		{openThreadsOf}
		onpick={openFromTree}
	/>
{/snippet}

{#snippet summary()}
	{counted(shownFileCount, 'file')}
	{#if showingCombined && range?.kind === 'combined'}
		in {counted(range.commits.length, 'new commit')}
	{:else if showingCommit}
		in this commit
	{/if}
	<DiffStat additions={shownAdditions} deletions={shownDeletions} class="ml-1" />
{/snippet}

<div
	class="grid grid-cols-1 gap-x-6 px-4 pt-3 [--file-top:calc(var(--header-h)+1px)] sm:[--file-top:calc(var(--header-h)+0.5rem+1px)] lg:grid-cols-[16rem_minmax(0,1fr)]"
>
	<nav
		bind:this={treeNav}
		aria-label="Changed files"
		class="-mx-2 hidden self-start px-0.5 pb-4 lg:sticky lg:top-[calc(var(--header-h)+0.75rem)] lg:block lg:max-h-[calc(100dvh-var(--header-h)-1.5rem)] lg:overflow-y-auto"
	>
		{@render tree()}
	</nav>

	<div class="grid min-w-0 grid-cols-1 content-start gap-3">
		<h1 class="flex gap-1.5 font-semibold tracking-tight">
			<span class="truncate">{title}</span>
			<span class="font-normal text-muted-foreground tabular-nums">#{number}</span>
		</h1>
		<div
			class="flex min-h-7 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground tabular-nums"
		>
			{#if reviewBase}
				<Segmented
					size="sm"
					label="Changes to show"
					options={[
						{ value: 'all', label: 'All changes' },
						{ value: SINCE_REVIEW, label: `Since your review ${ago(reviewBase.at)}` }
					]}
					value={sinceReview ? SINCE_REVIEW : 'all'}
					onchange={(shown: Shown) => goto(rangeHref(shown === SINCE_REVIEW), replacing)}
				/>
			{/if}
			<Button
				variant="outline"
				size="sm"
				class="font-normal lg:hidden"
				disabled={!files.length}
				onclick={() => (treeOpen = true)}
				><FolderTree class="text-muted-foreground" /><span>{@render summary()}</span></Button
			>
			<span class="max-lg:hidden">{@render summary()}</span>
			{#if shownFiles.length}
				<span class="flex items-center gap-1.5"
					><ProgressRing share={viewedShare} />{viewedCount} of {shownFiles.length} viewed</span
				>
			{/if}
			{#if files.length}
				<span class="ml-auto flex items-center gap-1.5">
					{#if wideScreen.current}
						<Segmented
							size="sm"
							label="Layout"
							options={LAYOUTS}
							value={layout}
							onchange={setLayout}
						/>
					{/if}
					<IconButton
						icon={allFolded ? ChevronsUpDown : ChevronsDownUp}
						label={allFolded ? 'Unfold all files' : 'Fold all files'}
						onclick={toggleAll}
					/>
				</span>
			{/if}
		</div>

		{#if canComment && showingSinceReview}
			<p class="text-xs text-muted-foreground">To comment on lines, switch to All changes.</p>
		{/if}
		{#if historyRewritten}
			<Notice>
				Hush cannot find the commit that you reviewed in the branch any more (for example, after a
				force push). These are all the changes.
			</Notice>
		{:else if showingCommit && range?.kind === 'by-commit'}
			{@const { commits } = range}
			{@const nameOf = (c: (typeof commits)[number]) => `${c.headline} (${c.oid.slice(0, 7)})`}
			<Notice>
				The branch merged its base branch after your review, so Hush shows the new commits one at a
				time, without the merge commits.
				{#if !commits.length}There are none.{/if}
				{#snippet actions()}
					{#if pickedCommit}
						<Select.Root
							type="single"
							value={pickedCommit.oid}
							onValueChange={(oid) => goto(commitHref(oid), replacing)}
						>
							<Select.Trigger size="sm" class="max-w-full" aria-label="Commit">
								<span class="truncate"
									>{commits.indexOf(pickedCommit) + 1} of {commits.length}: {nameOf(
										pickedCommit
									)}</span
								>
							</Select.Trigger>
							<Select.Content>
								{#each commits as commit (commit.oid)}
									<Select.Item value={commit.oid} label={nameOf(commit)} />
								{/each}
							</Select.Content>
						</Select.Root>
					{/if}
				{/snippet}
			</Notice>
		{/if}
		{#if !showingSinceReview && changedFiles > MAX_LISTED_FILES}
			<p class="text-xs text-muted-foreground">
				GitHub lists only the first {MAX_LISTED_FILES.toLocaleString()} files.
			</p>
		{/if}

		{#if q.isPending}
			<div class="grid animate-late gap-3" aria-hidden="true">
				<Skeleton class="h-72 w-full rounded-xl" />
				<Skeleton class="h-10 w-full rounded-xl" />
				<Skeleton class="h-48 w-full rounded-xl" />
			</div>
		{:else if q.isError}
			<EmptyState icon={CloudAlert} title="Could not load the changes">
				{q.error.message}
				{#snippet action()}<RetryButton query={q} />{/snippet}
			</EmptyState>
		{:else}
			{#each files as file, i (file.filename)}
				<div class="max-sm:-mx-4" data-filename={file.filename} {@attach watchFile}>
					{#if mountedFiles.has(file.filename)}
						<DiffFile
							{repo}
							{number}
							{file}
							folded={isFolded(file)}
							foldReason={foldReason(file)}
							viewedState={viewed[file.filename]}
							{split}
							threads={fileThreads(file)}
							onthreadschanged={refreshThreads}
							selection={selectionIn(file)}
							targetLine={targetLine?.filename === file.filename ? targetLine.line : null}
							{targetThread}
							canComment={commentingAllowed}
							onselect={(lines) => (selection = { file, ...lines })}
							ontoggle={() => {
								cursor = i;
								toggle(file);
							}}
							onviewed={() => {
								cursor = i;
								void toggleViewed(file);
							}}
						>
							{#snippet composer(lines, hunk)}
								{@const details = selectionDetails(file, hunk, lines)}
								{#if details}
									{#key details.draftKey}
										<LineCommentBox
											label={details.label}
											draftKey={details.draftKey}
											firstLine={details.firstLine}
											selectedText={details.selectedText}
											hasPendingReview={!!pendingReview}
											onsubmit={(body, single) => addComment(details.target, body, single)}
											oncancel={() => (selection = null)}
										/>
									{/key}
								{/if}
							{/snippet}
						</DiffFile>
					{:else}
						<section
							id={fileAnchor(file.filename)}
							class="scroll-mt-(--file-top) overflow-hidden border-y border-hairline font-mono text-xs leading-5 sm:rounded-xl sm:border-x"
							style:height={measuredHeights.get(heightKey(file))}
							aria-label={file.filename}
						>
							<p class="truncate px-3 py-2.5 text-muted-foreground">{file.filename}</p>
							{#if !isFolded(file)}
								<pre
									class="bg-panel pr-3 pl-[calc(5ch+3rem)] wrap-anywhere whitespace-pre-wrap">{file.patch}</pre>
							{/if}
						</section>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>

<Sheet open={treeOpen} title="Changed files" onclose={() => (treeOpen = false)}>
	<div class="max-h-[75dvh] overflow-y-auto overscroll-contain p-3 pt-6">{@render tree()}</div>
</Sheet>
