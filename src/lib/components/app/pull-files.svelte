<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { markdownEditor } from '$lib/textarea-edit';
	import { MediaQuery, SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { progressToast } from '$lib/progress-toast';
	import { api } from '$lib/api';
	import { ArmedConfirm } from '$lib/armed-confirm.svelte';
	import { commandFor, ignoreKey, keysOf } from '$lib/keys.svelte';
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
	import { ago } from '$lib/time';
	import { goto } from '$app/navigation';
	import {
		PULL_FILES_MAX_PAGES,
		PULL_FILES_PER_PAGE,
		buildFileTree,
		commentTarget,
		parsePatch,
		selectedNewText,
		type CommentTarget,
		type ReviewEvent,
		comparesOnlyNewCommits,
		fileAnchor,
		lineElementId,
		filesInTreeOrder,
		foldedByDefault,
		rangeSinceReview,
		threadElementId,
		threadsByPath,
		type DiffLineTarget,
		type ReviewRange,
		type FileTreeNode,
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
	import { cn } from '$lib/utils';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import DiffFile from './diff-file.svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import LineCommentBox from './line-comment-box.svelte';
	import { Button } from '$lib/components/ui/button';
	import Folder from '@lucide/svelte/icons/folder';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import FileIcon from '@lucide/svelte/icons/file';
	import MessageSquare from '@lucide/svelte/icons/message-square';
	import FileCheck from '@lucide/svelte/icons/file-check';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import { DROP_TARGET_CLASS, Uploads, setAttachTarget } from '$lib/attachments.svelte';
	import { setCommentSubject } from '$lib/comment-suggest.svelte';
	import { canAttach } from '$lib/shared/attachments';
	import Tip from './tip.svelte';

	let {
		repo,
		number,
		pullRequestId,
		head,
		lastReview,
		canComment,
		isAuthor,
		permission,
		changedFiles,
		additions,
		deletions
	}: {
		repo: string;
		number: number;
		pullRequestId: string;
		head: string;
		lastReview: { oid: string; at: string } | null;
		canComment: boolean;
		isAuthor: boolean;
		permission: string | null;
		changedFiles: number;
		additions: number;
		deletions: number;
	} = $props();

	const attachTarget = () => ({ repo, allowed: canAttach(permission) });
	setAttachTarget(attachTarget);
	setCommentSubject(() => ({ repo, number }));
	const summaryUploads = new Uploads(attachTarget);

	const MAX_LISTED_FILES = PULL_FILES_PER_PAGE * PULL_FILES_MAX_PAGES;
	const LAYOUT_KEY = 'hush:diff-layout';
	const SPLIT_LAYOUT = 'split';

	const wide = new MediaQuery('min-width: 1024px');
	let splitChosen = $state(browser && localStorage.getItem(LAYOUT_KEY) === SPLIT_LAYOUT);
	const split = $derived(splitChosen && wide.current);
	function setSplit(on: boolean) {
		splitChosen = on;
		if (on) localStorage.setItem(LAYOUT_KEY, SPLIT_LAYOUT);
		else localStorage.removeItem(LAYOUT_KEY);
	}
	const SINCE_PARAM = 'since';
	const SINCE_REVIEW = 'review';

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

	const allQ = createQuery(() => pullFilesQuery(repo, number, head, changedFiles));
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
				: (allQ.data ?? [])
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
	const commentingAllowed = $derived(canComment && !showingSinceReview && !!head);

	type Selection = { file: string; hunk: number; from: number; to: number };
	let selection = $state<Selection | null>(null);
	function selectLine(file: PullFile, hunk: number, at: number, extend: boolean) {
		selection =
			extend && selection?.file === file.filename && selection.hunk === hunk
				? { ...selection, to: at }
				: { file: file.filename, hunk, from: at, to: at };
	}

	function selectionDetails(file: PullFile, chosen: Selection) {
		const hunk = parsePatch(file.patch ?? '')[chosen.hunk];
		if (!hunk) return null;
		const target = commentTarget(file.filename, hunk, chosen.from, chosen.to);
		if (!target) return null;
		const lines = target.startLine
			? `lines ${target.startLine}–${target.line}`
			: `line ${target.line}`;
		const side = target.side === 'LEFT' ? ' (old)' : '';
		return {
			target,
			label: `${file.filename}, ${lines}${side}`,
			selectedText: selectedNewText(hunk, chosen.from, chosen.to),
			draftKey: `${repo}#${number}:${file.filename}:${target.side}:${target.startLine ?? target.line}-${target.line}`
		};
	}

	async function addComment(target: CommentTarget, body: string, single: boolean) {
		const submitted = selection;
		const progress = progressToast(single ? 'Posting comment…' : 'Adding to your pending review…');
		try {
			await api.addLineComment(
				{ repo, number, pullRequestId, commitOid: head },
				target,
				body,
				single
			);
			if (selection === submitted) selection = null;
			await refreshThreads();
			progress.success(single ? 'Comment posted' : 'Added to your pending review');
			return true;
		} catch (err) {
			progress.error((err as Error).message);
			return false;
		}
	}

	type ReviewChoice = { event: ReviewEvent; label: string };
	const REVIEW_CHOICES: ReviewChoice[] = [
		{ event: 'COMMENT', label: 'Comment' },
		{ event: 'APPROVE', label: 'Approve' },
		{ event: 'REQUEST_CHANGES', label: 'Request changes' }
	];
	const reviewChoices = $derived(
		isAuthor ? REVIEW_CHOICES.filter((c) => c.event === 'COMMENT') : REVIEW_CHOICES
	);
	let submitting = $state(false);
	let reviewEvent = $state<ReviewEvent>('COMMENT');
	let reviewSummary = $state('');
	let reviewBusy = $state<'submit' | 'discard' | null>(null);
	const discardConfirm = new ArmedConfirm();
	onDestroy(() => discardConfirm.dispose());
	const confirmingDiscard = $derived(!!pendingReview && discardConfirm.isArmed(pendingReview.id));

	async function submitReview() {
		if (!pendingReview || reviewBusy || summaryUploads.pending) return;
		if (reviewEvent === 'REQUEST_CHANGES' && !reviewSummary.trim())
			return void toast.error('Say what to change in the summary.');
		reviewBusy = 'submit';
		const progress = progressToast('Submitting review…');
		try {
			await api.submitReview(pendingReview.id, reviewEvent, reviewSummary);
			submitting = false;
			reviewSummary = '';
			await Promise.all([
				refreshThreads(),
				queryClient.refetchQueries({ queryKey: keys.peek(repo, number) })
			]);
			progress.success('Review submitted');
		} catch (err) {
			progress.error((err as Error).message);
		} finally {
			reviewBusy = null;
		}
	}

	async function discardReview() {
		if (!pendingReview || reviewBusy) return;
		if (!confirmingDiscard) return discardConfirm.arm(pendingReview.id);
		reviewBusy = 'discard';
		const progress = progressToast('Discarding pending review…');
		try {
			await api.discardReview(pendingReview.id);
			discardConfirm.disarm();
			submitting = false;
			await refreshThreads();
			progress.success('Pending review discarded');
		} catch (err) {
			progress.error((err as Error).message);
		} finally {
			reviewBusy = null;
		}
	}

	const viewedQ = createQuery(() => pullViewedQuery(repo, number));
	const viewed = $derived<ViewedFiles>(viewedQ.data?.viewed ?? {});
	const isViewed = (file: PullFile) => viewed[file.filename] === 'VIEWED';
	const viewedCount = $derived(shownFiles.filter(isViewed).length);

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
		foldChoices.set(name, nowViewed);
		try {
			await api.setFileViewed(pullRequestId, name, nowViewed);
		} catch (err) {
			setViewedEntry(name, viewedBefore);
			if (foldBefore === undefined) foldChoices.delete(name);
			else foldChoices.set(name, foldBefore);
			toast.error((err as Error).message, { description: file.filename });
		}
	}

	const tree = $derived(buildFileTree(shownFiles));
	const files = $derived(filesInTreeOrder(tree));
	const indexByFilename = $derived(new Map(files.map((f, i) => [f.filename, i])));

	const TREE_INDENT_PX = 12;
	const TREE_GUIDE_OFFSET_PX = 10;
	const closedFolders = new SvelteSet<string>();
	function toggleFolder(path: string) {
		if (closedFolders.has(path)) closedFolders.delete(path);
		else closedFolders.add(path);
	}

	const foldChoices = new SvelteMap<string, boolean>();
	const foldReason = (file: PullFile) => (isViewed(file) ? 'viewed' : foldedByDefault(file));
	const isFolded = (file: PullFile) => foldChoices.get(file.filename) ?? !!foldReason(file);
	const toggle = (file: PullFile) => foldChoices.set(file.filename, !isFolded(file));
	function setAllFolded(folded: boolean) {
		for (const file of files) foldChoices.set(file.filename, folded);
	}

	let cursor = $state(-1);

	const SETTLE_MS = 300;
	const MOUNT_MARGIN = '1500px 0px';
	const FILE_HEADER_PX = 31;
	const FOLD_NOTE_PX = 64;
	const DIFF_ROW_PX = 24;

	const mountedFiles = new SvelteSet<string>();
	const pinnedFiles = new SvelteSet<string>();
	const measuredHeights = new SvelteMap<string, number>();
	const heightKey = (file: PullFile) => `${file.filename}\n${isFolded(file)}`;

	function estimatedHeight(file: PullFile): number {
		if (isFolded(file)) return foldReason(file) ? FOLD_NOTE_PX : FILE_HEADER_PX;
		if (!file.patch) return FOLD_NOTE_PX;
		return FILE_HEADER_PX + file.patch.split('\n').length * DIFF_ROW_PX;
	}

	const keepsMounted = (filename: string) =>
		pinnedFiles.has(filename) || selection?.file === filename;

	const fileObserver =
		typeof IntersectionObserver === 'function'
			? new IntersectionObserver(
					(entries) => {
						for (const entry of entries) {
							const filename = (entry.target as HTMLElement).dataset.filename;
							if (!filename) continue;
							if (entry.isIntersecting) {
								mountedFiles.add(filename);
								continue;
							}
							if (!mountedFiles.has(filename) || keepsMounted(filename)) continue;
							const file = files.find((f) => f.filename === filename);
							if (file) measuredHeights.set(heightKey(file), entry.boundingClientRect.height);
							mountedFiles.delete(filename);
						}
					},
					{ rootMargin: MOUNT_MARGIN }
				)
			: null;

	$effect(() => () => fileObserver?.disconnect());

	function watchFile(element: HTMLElement) {
		const filename = element.dataset.filename;
		if (!filename) return;
		const pin = () => pinnedFiles.add(filename);
		element.addEventListener('pointerdown', pin);
		element.addEventListener('focusin', pin);
		if (fileObserver) fileObserver.observe(element);
		else mountedFiles.add(filename);
		return () => {
			element.removeEventListener('pointerdown', pin);
			element.removeEventListener('focusin', pin);
			fileObserver?.unobserve(element);
		};
	}

	const CURRENT_FILE_OFFSET_PX = 120;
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
		if (ignoreKey(e)) return;
		const cmd = commandFor(e, ['page']);
		const run: Record<string, () => void> = {
			'page.nextFile': () => reveal(Math.min(cursor + 1, files.length - 1)),
			'page.prevFile': () => reveal(Math.max(cursor - 1, 0)),
			'page.foldFile': () => {
				const file = files[Math.max(cursor, 0)];
				if (file) toggle(file);
			},
			'page.splitView': () => wide.current && setSplit(!splitChosen),
			'page.viewFile': () => {
				const file = files[Math.max(cursor, 0)];
				if (file) void toggleViewed(file);
			}
		};
		const fn = cmd ? run[cmd] : undefined;
		if (!fn || !files.length) return;
		e.preventDefault();
		fn();
	}
</script>

<svelte:window onkeydown={onKey} />

{#snippet treeNodes(nodes: FileTreeNode[], depth: number)}
	{#each nodes as node (node.kind === 'file' ? node.file.filename : `${node.path}/`)}
		{#if node.kind === 'folder'}
			{@const open = !closedFolders.has(node.path)}
			{@const FolderIcon = open ? FolderOpen : Folder}
			<li class="grid grid-cols-[minmax(0,1fr)]">
				<button
					type="button"
					class="flex min-w-0 items-center gap-1 rounded-md py-1 pr-2 text-left hover:bg-muted"
					style:padding-left="{depth * TREE_INDENT_PX + 4}px"
					aria-expanded={open}
					onclick={() => toggleFolder(node.path)}
				>
					<ChevronRight
						class={cn(
							'size-3 shrink-0 text-muted-foreground transition-transform',
							open && 'rotate-90'
						)}
					/>
					<FolderIcon class="size-3.5 shrink-0 text-muted-foreground" />
					<span class="min-w-0 truncate font-mono">{node.name}</span>
				</button>
				{#if open}
					<ul
						class="relative grid grid-cols-[minmax(0,1fr)] before:absolute before:inset-y-0 before:left-(--tree-guide) before:w-px before:bg-border"
						style:--tree-guide="{depth * TREE_INDENT_PX + TREE_GUIDE_OFFSET_PX}px"
					>
						{@render treeNodes(node.children, depth + 1)}
					</ul>
				{/if}
			</li>
		{:else}
			{@const index = indexByFilename.get(node.file.filename) ?? -1}
			<li class="grid grid-cols-[minmax(0,1fr)]">
				<a
					href="#{fileAnchor(node.file.filename)}"
					onclick={(e) => {
						e.preventDefault();
						foldChoices.set(node.file.filename, false);
						void tick().then(() => reveal(index));
					}}
					aria-current={index === cursor ? 'location' : undefined}
					class={cn(
						'flex min-w-0 items-center gap-1.5 rounded-md py-1 pr-2 transition-colors duration-200 ease-out hover:bg-muted',
						index === cursor && 'bg-muted text-foreground'
					)}
					style:padding-left="{depth * TREE_INDENT_PX + 20}px"
				>
					{#if viewed[node.file.filename] === 'VIEWED'}
						<FileCheck class="size-3.5 shrink-0 text-signal-merge" aria-label="Viewed" />
					{:else if viewed[node.file.filename] === 'DISMISSED'}
						<FileDiff
							class="size-3.5 shrink-0 text-signal-warn"
							aria-label="Changed since you viewed it"
						/>
					{:else}
						<FileIcon class="size-3.5 shrink-0 text-muted-foreground" />
					{/if}
					<span
						class={cn(
							'min-w-0 flex-1 truncate font-mono transition-[font-weight,color] duration-200 ease-out',
							viewed[node.file.filename] === 'VIEWED' && 'text-muted-foreground',
							index === cursor && 'font-semibold text-foreground'
						)}>{node.name}</span
					>
					{#if openThreadsOf(node.file)}
						<Tip focusable={false} text="{openThreadsOf(node.file)} open review threads">
							{#snippet children(threadProps)}
								<span
									{...threadProps}
									class="flex shrink-0 items-center gap-0.5 text-signal-reply tabular-nums"
									><MessageSquare class="size-3" />{openThreadsOf(node.file)}</span
								>
							{/snippet}
						</Tip>
					{/if}
					<span class="shrink-0 text-signal-merge tabular-nums">+{node.file.additions}</span>
					<span class="shrink-0 text-signal-fail tabular-nums">−{node.file.deletions}</span>
				</a>
			</li>
		{/if}
	{/each}
{/snippet}

<div class="grid grid-cols-[minmax(0,1fr)] gap-4 px-3 pt-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
	<nav
		bind:this={treeNav}
		aria-label="Changed files"
		class="hidden self-start lg:sticky lg:top-[calc(4rem+1px)] lg:block lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto"
	>
		<ul class="grid grid-cols-[minmax(0,1fr)] text-xs">
			{@render treeNodes(tree, 0)}
		</ul>
	</nav>

	<div class="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
			{#if reviewBase}
				<nav aria-label="Changes to show" class="flex items-center rounded-md border p-0.5">
					<a
						href={rangeHref(false)}
						data-sveltekit-replacestate
						data-sveltekit-noscroll
						aria-current={sinceReview ? undefined : 'page'}
						class={cn(
							'rounded px-2 py-0.5 hover:text-foreground',
							!sinceReview && 'bg-muted text-foreground'
						)}>All changes</a
					>
					<Tip text="Since your review {ago(reviewBase.at)}">
						{#snippet children(props)}
							<a
								{...props}
								href={rangeHref(true)}
								data-sveltekit-replacestate
								data-sveltekit-noscroll
								aria-current={sinceReview ? 'page' : undefined}
								class={cn(
									'rounded px-2 py-0.5 hover:text-foreground',
									sinceReview && 'bg-muted text-foreground'
								)}>Since your review</a
							>
						{/snippet}
					</Tip>
				</nav>
			{/if}
			<span
				>{shownFileCount}
				{shownFileCount === 1 ? 'file' : 'files'}
				{showingCombined && range?.kind === 'combined'
					? `changed in ${range.commits.length} new ${range.commits.length === 1 ? 'commit' : 'commits'}`
					: showingCommit
						? 'changed in this commit'
						: 'changed'}
				<span class="text-signal-merge tabular-nums">+{shownAdditions}</span>
				<span class="text-signal-fail tabular-nums">−{shownDeletions}</span></span
			>
			{#if shownFiles.length}
				<span class="tabular-nums">{viewedCount} of {shownFiles.length} viewed</span>
			{/if}
			{#if files.length}
				<span class="ml-auto flex items-center gap-3">
					{#if wide.current}
						<span
							class="flex items-center rounded-md border p-0.5"
							role="group"
							aria-label="Layout"
						>
							<button
								type="button"
								aria-pressed={!split}
								class={cn(
									'rounded px-2 py-0.5 hover:text-foreground',
									!split && 'bg-muted text-foreground'
								)}
								onclick={() => setSplit(false)}>Unified</button
							>
							<button
								type="button"
								aria-pressed={split}
								class={cn(
									'rounded px-2 py-0.5 hover:text-foreground',
									split && 'bg-muted text-foreground'
								)}
								onclick={() => setSplit(true)}>Split</button
							>
						</span>
					{/if}
					<button
						type="button"
						class="underline-offset-2 hover:text-foreground hover:underline"
						onclick={() => setAllFolded(false)}>Unfold all</button
					>
					<button
						type="button"
						class="underline-offset-2 hover:text-foreground hover:underline"
						onclick={() => setAllFolded(true)}>Fold all</button
					>
				</span>
			{/if}
		</div>
		{#if pendingReview}
			<div
				class="sticky top-[calc(3.5rem+1px)] z-10 grid gap-2 rounded-lg border border-signal-review/40 bg-background p-2 text-xs shadow-sm"
			>
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-medium text-foreground"
						>Your review: {pendingReview.comments} pending {pendingReview.comments === 1
							? 'comment'
							: 'comments'}</span
					>
					<span class="text-muted-foreground">Only you can see them until you submit.</span>
					<span class="ml-auto flex gap-2">
						<Button
							size="sm"
							variant="ghost"
							disabled={!!reviewBusy}
							class={cn(confirmingDiscard && 'text-destructive')}
							onclick={() => void discardReview()}
							>{confirmingDiscard ? 'Confirm: discard' : 'Discard'}</Button
						>
						<Button size="sm" disabled={!!reviewBusy} onclick={() => (submitting = !submitting)}
							>Submit review</Button
						>
					</span>
				</div>
				{#if submitting}
					<div class="grid gap-2 border-t pt-2">
						<textarea
							bind:value={reviewSummary}
							rows="2"
							placeholder="Summary (optional, except for Request changes)"
							aria-label="Review summary"
							class={cn(
								'w-full resize-y rounded-md border bg-background px-2 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
								DROP_TARGET_CLASS
							)}
							{@attach summaryUploads.textarea}
							{@attach markdownEditor}
							{@attach (node) => {
								node.focus();
							}}
							onkeydown={(e) => {
								if (commandFor(e, ['editor']) === 'editor.send') {
									e.preventDefault();
									if (!e.repeat) void submitReview();
								}
							}}></textarea>
						<div class="flex flex-wrap items-center gap-3">
							{#each reviewChoices as choice (choice.event)}
								<label class="flex items-center gap-1.5 text-sm">
									<input
										type="radio"
										name="review-event"
										value={choice.event}
										bind:group={reviewEvent}
									/>
									{choice.label}
								</label>
							{/each}
							<span class="ml-auto hidden text-xs text-muted-foreground sm:inline"
								>{keysOf('editor.send')[0] ?? ''} to submit</span
							>
							<Button
								size="sm"
								class="ml-auto sm:ml-0"
								disabled={!!reviewBusy || !!summaryUploads.pending}
								onclick={() => void submitReview()}
							>
								{#if reviewBusy === 'submit'}<LoaderCircle class="animate-spin" />{/if}
								Submit
							</Button>
						</div>
					</div>
				{/if}
			</div>
		{/if}
		{#if canComment && showingSinceReview}
			<p class="text-xs text-muted-foreground">To comment on lines, switch to All changes.</p>
		{/if}
		{#if historyRewritten}
			<p class="rounded-md border border-signal-warn/40 bg-signal-warn/10 px-3 py-2 text-xs">
				Hush cannot find the commit that you reviewed in the branch any more (for example, after a
				force push). These are all the changes.
			</p>
		{:else if showingCommit && range?.kind === 'by-commit'}
			<div
				class="grid gap-2 rounded-md border border-signal-reply/30 bg-signal-reply/8 px-3 py-2 text-xs"
			>
				<p>
					The branch merged its base branch after your review, so Hush shows the new commits one at
					a time. Merge commits are left out.
				</p>
				{#if range.commits.length}
					<label class="flex min-w-0 items-center gap-2">
						<span class="shrink-0 text-muted-foreground">Commit</span>
						<select
							class="min-w-0 flex-1 truncate rounded-md border bg-background px-2 py-1"
							value={pickedCommit?.oid}
							onchange={(e) =>
								goto(commitHref(e.currentTarget.value), {
									replaceState: true,
									noScroll: true,
									keepFocus: true
								})}
						>
							{#each range.commits as c, i (c.oid)}
								<option value={c.oid}
									>{i + 1} of {range.commits.length}: {c.headline} ({c.oid.slice(0, 7)})</option
								>
							{/each}
						</select>
					</label>
				{:else}
					<p class="text-muted-foreground">There are no new commits other than merges.</p>
				{/if}
			</div>
		{/if}
		{#if !showingSinceReview && changedFiles > MAX_LISTED_FILES}
			<p class="text-xs text-muted-foreground">
				GitHub lists only the first {MAX_LISTED_FILES.toLocaleString()} files.
			</p>
		{/if}

		{#if q.isPending}
			<Skeleton class="h-8 w-full" />
			<Skeleton class="h-48 w-full" />
			<Skeleton class="h-8 w-full" />
		{:else if q.isError}
			<p class="text-sm">
				Hush cannot show the changes. <span class="text-muted-foreground">{q.error.message}</span>
			</p>
		{:else}
			{#each files as file, i (file.filename)}
				<div data-filename={file.filename} {@attach watchFile}>
					{#if mountedFiles.has(file.filename)}
						<DiffFile
							{repo}
							{number}
							contentRef={showingCommit ? (pickedCommit?.oid ?? null) : head || null}
							{file}
							folded={isFolded(file)}
							foldReason={foldReason(file)}
							current={i === cursor}
							viewedState={viewed[file.filename]}
							{split}
							threads={fileThreads(file)}
							onthreadschanged={refreshThreads}
							selection={selection?.file === file.filename ? selection : null}
							targetLine={targetLine?.filename === file.filename ? targetLine.line : null}
							{targetThread}
							canComment={commentingAllowed}
							onselect={(hunk, at, extend) => selectLine(file, hunk, at, extend)}
							ontoggle={() => {
								cursor = i;
								toggle(file);
							}}
							onviewed={() => {
								cursor = i;
								void toggleViewed(file);
							}}
						>
							{#snippet composer()}
								{@const details = selection && selectionDetails(file, selection)}
								{#if details}
									{#key details.draftKey}
										<LineCommentBox
											label={details.label}
											draftKey={details.draftKey}
											selectedText={details.target.side === 'RIGHT' ? details.selectedText : null}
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
							class="scroll-mt-28 overflow-hidden rounded-lg border"
							style:height="{measuredHeights.get(heightKey(file)) ?? estimatedHeight(file)}px"
							aria-label={file.filename}
						>
							<p class="truncate bg-muted/40 px-2 py-1.5 font-mono text-xs text-muted-foreground">
								{file.filename}
							</p>
						</section>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>
