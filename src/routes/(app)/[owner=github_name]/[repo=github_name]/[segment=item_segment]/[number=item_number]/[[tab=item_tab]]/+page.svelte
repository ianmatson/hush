<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { afterNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { commandFor, ignoreKey, keysOf } from '$lib/keys.svelte';
	import { itemsQuery, meQuery, peekQuery, reviewThreadsQuery } from '$lib/queries';
	import { setAttachTarget } from '$lib/attachments.svelte';
	import { setCommentSubject } from '$lib/comment-suggest.svelte';
	import { canAttach } from '$lib/shared/attachments';
	import { noteOpened } from '$lib/recheck';
	import { clearNotificationsFor } from '$lib/notification-clear';
	import { itemCommands, type ItemActionContext } from '$lib/dash-actions';
	import { compose, focusComposer } from '$lib/gh-act.svelte';
	import {
		UNTIL_NEW_ACTIVITY,
		copyLinks,
		markItemsSeen,
		setItemsRead,
		snoozeItems,
		toggleMuteItems,
		unsnoozeItems
	} from '$lib/item-actions';
	import { palette } from '$lib/palette.svelte';
	import { START_PAGE_KEY, startPath } from '$lib/start-page';
	import { shortcutsFor, shortcutsOf, type Shortcut } from '$lib/shortcuts';
	import type { KeyScope } from '$lib/shared/keymap';
	import type { DashItem } from '$lib/shared/types';
	import {
		FILES_TAB,
		ITEM_PATH_SEGMENTS,
		githubItemUrl,
		itemPagePath,
		kindOfItemSegment
	} from '$lib/shared/item-page';
	import { subjectKey } from '$lib/shared/subject';
	import { findStacks, stackByMember, type StackMember } from '$lib/shared/stacks';
	import { cn } from '$lib/utils';
	import { SlidingPill } from '$lib/components/ui/sliding-pill';
	import Dock from '$lib/components/app/dock.svelte';
	import FinishReview from '$lib/components/app/finish-review.svelte';
	import GhActions from '$lib/components/app/gh-actions.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import PeekBody from '$lib/components/app/peek-body.svelte';
	import PullFiles from '$lib/components/app/pull-files.svelte';
	import ScrollToBottom from '$lib/components/app/scroll-to-bottom.svelte';
	import ShortcutsDialog from '$lib/components/app/shortcuts-dialog.svelte';
	import SnoozeButton from '$lib/components/app/snooze-button.svelte';
	import StackStrip from '$lib/components/app/stack-strip.svelte';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Link from '@lucide/svelte/icons/link';

	const SEEN_AFTER_MS = 1500;
	const PAGE_KEY_SCOPES: KeyScope[] = ['list', 'item', 'page'];

	const repo = $derived(`${page.params.owner}/${page.params.repo}`);
	const number = $derived(Number(page.params.number));
	const itemKey = $derived(subjectKey(repo, number));

	const q = createQuery(() => peekQuery(repo, number));
	const me = createQuery(meQuery);

	const pr = $derived(q.data?.kind === 'pr' ? q.data.pr : undefined);
	const onFilesTab = $derived(page.params.tab === FILES_TAB && q.data?.kind !== 'issue');
	const itemTitle = $derived(q.data?.title ?? `${repo}#${number}`);
	const title = $derived(onFilesTab ? `Files · ${itemTitle}` : itemTitle);
	const kind = $derived(q.data?.kind ?? kindOfItemSegment(page.params.segment) ?? 'issue');
	const itemUrl = $derived(q.data?.url ?? githubItemUrl(repo, number, kind));
	const githubUrl = $derived(onFilesTab ? `${itemUrl}/${FILES_TAB}` : itemUrl);
	const conversationPath = $derived(itemPagePath(repo, number, kind));
	const filesPath = $derived(`${conversationPath}/${FILES_TAB}`);

	setAttachTarget(() => ({ repo, allowed: canAttach(q.data?.can.permission ?? null) }));
	setCommentSubject(() => ({ repo, number }));
	const threads = createQuery(() => ({
		...reviewThreadsQuery(repo, number),
		enabled: onFilesTab
	}));
	const pendingReview = $derived(threads.data?.pendingReview);

	const items = createQuery(itemsQuery);
	const dashItem = $derived(items.data?.rows.find((i) => i.id === itemKey));
	const stack = $derived(
		stackByMember(findStacks(items.data?.rows.filter((i) => i.kind === 'pr') ?? [])).get(itemKey)
	);
	let helpOpen = $state(false);
	let pageContent = $state<HTMLElement | null>(null);

	function showTab(files: boolean) {
		if (kind !== 'pr' || files === onFilesTab) return;
		return goto(files ? filesPath : conversationPath, {
			replaceState: true,
			noScroll: true,
			keepFocus: true
		});
	}

	function openStackMember(m: StackMember) {
		const path = itemPagePath(m.repo, m.number, 'pr');
		return goto(onFilesTab ? `${path}/${FILES_TAB}` : path, { replaceState: true });
	}

	function stepStack(direction: 1 | -1) {
		if (!stack) return;
		const at = stack.membersBottomFirst.findIndex((m) => m.key === itemKey);
		const next = stack.membersBottomFirst[at + direction];
		if (next) openStackMember(next);
	}

	const SVELTEKIT_HISTORY_INDEX = 'sveltekit:history';

	function historyIndex(): number | null {
		const index = history.state?.[SVELTEKIT_HISTORY_INDEX];
		return typeof index === 'number' ? index : null;
	}

	let listHistoryIndex: number | null = null;
	afterNavigate(({ from }) => {
		if (from?.route.id === page.route.id) return;
		const here = historyIndex();
		listHistoryIndex = from?.url && here !== null ? here - 1 : null;
	});

	function startListPath() {
		const views = me.data?.settings.views;
		return views?.length ? startPath(views, localStorage.getItem(START_PAGE_KEY)) : '/v';
	}

	function back() {
		const here = historyIndex();
		if (listHistoryIndex !== null && here !== null && here > listHistoryIndex)
			history.go(listHistoryIndex - here);
		else goto(startListPath());
	}

	$effect(() => {
		const loadedKind = q.data?.kind;
		if (!loadedKind) return;
		const wrongSegment = ITEM_PATH_SEGMENTS[loadedKind] !== page.params.segment;
		const filesOnIssue = loadedKind === 'issue' && page.params.tab === FILES_TAB;
		if (!wrongSegment && !filesOnIssue) return;
		const path = itemPagePath(repo, number, loadedKind);
		replaceState(onFilesTab ? `${path}/${FILES_TAB}${page.url.hash}` : path, page.state);
	});

	async function focusComposerOnConversationTab() {
		await showTab(false);
		await tick();
		focusComposer(compose.intent);
	}

	let composerRequestsSeen = compose.focus;
	$effect(() => {
		const requests = compose.focus;
		if (requests === composerRequestsSeen) return;
		composerRequestsSeen = requests;
		untrack(() => {
			if (onFilesTab) focusComposerOnConversationTab();
		});
	});

	const isPageVisible = () => document.visibilityState === 'visible';
	let pageVisible = $state(isPageVisible());
	const itemLoaded = $derived(!!q.data);
	let seenSettledFor: string | null = null;
	let seenTimer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const key = itemKey;
		if (!itemLoaded || !pageVisible || seenSettledFor === key) return;
		seenTimer = setTimeout(() => {
			seenSettledFor = key;
			markItemsSeen([key]);
		}, SEEN_AFTER_MS);
		return () => clearTimeout(seenTimer);
	});

	$effect(() => {
		if (me.data?.settings.clearNotifications === 'item') clearNotificationsFor(itemKey);
	});

	function setReadHere(ids: string[], read: boolean) {
		clearTimeout(seenTimer);
		seenSettledFor = itemKey;
		return setItemsRead(ids, read);
	}

	const itemActions: ItemActionContext = {
		byId: (id) => (id === dashItem?.id ? dashItem : undefined),
		snooze: snoozeItems,
		unsnooze: unsnoozeItems,
		toggleMute: toggleMuteItems,
		setRead: setReadHere,
		copyLinks: () => copyLinks([githubUrl])
	};

	$effect(() =>
		palette.register(() =>
			itemCommands(itemActions, [itemKey], {
				snoozed: !!dashItem?.dismissed,
				detail: `${repo}#${number}`,
				keyScopes: PAGE_KEY_SCOPES
			})
		)
	);

	function ifInYourViews(act: (item: DashItem) => unknown) {
		return () => {
			if (dashItem) act(dashItem);
			else
				toast('Not in your views', {
					description: 'Snooze, mute, and unread work only for items in your views.'
				});
		};
	}

	const helpShortcuts = $derived<Shortcut[]>([
		...shortcutsFor(['global']),
		[[...keysOf('list.escape'), ...keysOf('list.fullPage')].join(' / '), 'Back'],
		...shortcutsOf(['list.openGitHub', 'list.search', 'list.help']),
		...shortcutsFor(kind === 'pr' ? ['item', 'peek', 'page'] : ['item', 'peek'])
	]);

	function onKey(e: KeyboardEvent) {
		if (ignoreKey(e)) return;
		const cmd = commandFor(e, PAGE_KEY_SCOPES);
		const run: Record<string, () => void> = {
			'page.conversation': () => showTab(false),
			'page.files': () => showTab(true),
			'list.escape': back,
			'list.fullPage': back,
			'list.openGitHub': () => {
				window.open(githubUrl, '_blank', 'noopener');
				noteOpened(githubUrl);
			},
			'list.search': () => (palette.open = true),
			'list.help': () => (helpOpen = true),
			'list.copy': () => itemActions.copyLinks([itemKey]),
			'dash.stackUp': () => stepStack(1),
			'dash.stackDown': () => stepStack(-1),
			'dash.snooze': ifInYourViews((i) =>
				i.dismissed ? itemActions.unsnooze([i.id]) : itemActions.snooze([i.id], UNTIL_NEW_ACTIVITY)
			),
			'dash.mute': ifInYourViews((i) => itemActions.toggleMute([i.id])),
			'dash.read': ifInYourViews((i) => itemActions.setRead([i.id], !!i.unread))
		};
		const fn = cmd ? run[cmd] : undefined;
		if (!fn) return;
		e.preventDefault();
		fn();
	}
</script>

<svelte:head><title>{title} · Hush</title></svelte:head>
<svelte:window onkeydown={onKey} />
<svelte:document onvisibilitychange={() => (pageVisible = isPageVisible())} />

{#snippet stackCard()}
	{#if stack}
		<StackStrip
			{stack}
			currentKey={itemKey}
			outsideLabel="not in your views"
			class="rounded-xl bg-card shadow-raised [--surface:var(--card)]"
			onpick={openStackMember}
		/>
	{/if}
{/snippet}

{#snippet tab(label: string, href: string, on: boolean, count?: number)}
	<a
		{href}
		data-sveltekit-replacestate
		data-sveltekit-noscroll
		aria-current={on ? 'page' : undefined}
		class={cn(
			'touch-target relative flex h-7 pressable items-center gap-1.5 rounded-lg px-2.5 text-ui font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
			on && 'text-foreground'
		)}
		>{label}{#if count}<span class="font-normal text-muted-foreground tabular-nums">{count}</span
			>{/if}</a
	>
{/snippet}

<div
	bind:this={pageContent}
	data-item-page
	data-page-width={onFilesTab ? 'files' : kind}
	data-item-ready={onFilesTab ? itemKey : undefined}
	class="mx-auto min-h-[calc(100dvh-var(--header-h)-1px)] max-w-(--page-max-w) bg-background pb-24"
>
	{#if onFilesTab && pr}
		<PullFiles
			{repo}
			{number}
			pullRequestId={q.data?.can.id ?? ''}
			head={q.data?.can.pr?.headOid ?? ''}
			lastReview={pr.lastReview ?? null}
			canComment={!!q.data?.can.comment}
			changedFiles={pr.files}
			additions={pr.additions}
			deletions={pr.deletions}
		/>
	{:else if !onFilesTab}
		{#key itemKey}
			<PeekBody {repo} {number} item={dashItem} page aside={stackCard} />
		{/key}
	{/if}
	{#if !onFilesTab}
		<div
			class="sticky bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.75rem)] h-0 lg:bottom-[calc(max(1rem,env(safe-area-inset-bottom))+0.375rem)]"
		>
			<ScrollToBottom scroller={window} content={pageContent} class="absolute right-4 bottom-0" />
		</div>
	{/if}
</div>

<Dock label="Page">
	<IconButton icon={ArrowLeft} label="Back" keys={keysOf('list.escape')[0]} onclick={back} />
	<hr />
	{#if kind === 'pr'}
		<nav aria-label="Pull request" class="relative isolate flex items-center gap-0.5">
			<SlidingPill
				target="[aria-current='page']"
				follow={onFilesTab}
				class="-z-10 rounded-lg bg-muted"
			/>
			{@render tab('Conversation', conversationPath, !onFilesTab)}
			{@render tab('Files', filesPath, onFilesTab, pr?.files)}
		</nav>
		<hr />
	{/if}
	<div class={cn('contents', pendingReview && 'max-sm:hidden')}>
		{#if dashItem}
			{@const i = dashItem}
			<SnoozeButton
				snoozed={!!i.dismissed}
				items={[i]}
				iconOnly
				onpick={(choice) => itemActions.snooze([i.id], choice)}
				onwake={() => itemActions.unsnooze([i.id])}
			/>
		{/if}
		<IconButton
			icon={Link}
			label="Copy link"
			keys={keysOf('list.copy')[0]}
			class="max-sm:hidden"
			onclick={() => copyLinks([githubUrl])}
		/>
		<IconButton
			icon={ExternalLink}
			label="Open on GitHub"
			keys={keysOf('list.openGitHub')[0]}
			href={githubUrl}
			target="_blank"
			rel="noreferrer"
			onclick={() => noteOpened(githubUrl)}
		/>
	</div>
	<GhActions {repo} {number} need={null} moreAsIcon />
	{#if pendingReview}
		{#key pendingReview.id}
			<FinishReview {repo} {number} pending={pendingReview} isAuthor={!!q.data?.can.author} />
		{/key}
	{/if}
</Dock>

<ShortcutsDialog bind:open={helpOpen} shortcuts={helpShortcuts} />
