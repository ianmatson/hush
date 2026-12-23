<script lang="ts">
	import { closeRowMenus } from '$lib/row-menus.svelte';
	import { tick, untrack } from 'svelte';
	import { listCommands, listMenu, type ListContext } from '$lib/item-commands';
	import { copyLinks } from '$lib/copy-links';
	import {
		markItemsSeen,
		pinItems,
		setItemsRead,
		snoozeItems,
		toggleMuteItems,
		unsnoozeItems
	} from '$lib/item-actions';
	import type { SnoozeChoice } from '$lib/shared/item-snooze';
	import SnoozeButton from './snooze-button.svelte';
	import { itemKeys } from '$lib/item-keys';
	import { ignoreKey, keyActivatesFocusedControl, runCommand } from '$lib/keys.svelte';
	import { itemPagePath, itemPagePathFromGitHubUrl } from '$lib/shared/item-page';
	import { VIEW_SCOPES } from '$lib/shared/keymap';
	import { goto } from '$app/navigation';
	import { BASE_MS, easeOut, unlessCalm } from '$lib/motion';
	import { createQuery, type CreateQueryResult } from '@tanstack/svelte-query';
	import { attempt } from '$lib/attempt';
	import { awaitsFirstRead, type ItemsResponse } from '$lib/model/present';
	import { meQuery, peekQuery, queryClient } from '$lib/queries';
	import { dismissNote, dismissedNotes } from '$lib/dismissed-notes.svelte';
	import { Selection } from '$lib/selection.svelte';
	import { listTarget } from '$lib/list-target';
	import { tokenHelp } from '$lib/token-help';
	import {
		inSavedView,
		inViewPopulation,
		inYourViews,
		viewPopulation,
		savedViewSections
	} from '$lib/shared/view-projection';
	import DisplayMenu from './display-menu.svelte';
	import {
		CLOSED_SECTION,
		groupByLabel,
		groupByOptions,
		projectsHolding
	} from '$lib/shared/grouping';
	import { HIDDEN_LABELS, hiddenIn, hides, withHidden } from '$lib/shared/hideable';
	import { projectAccessOf } from '$lib/shared/projects';
	import {
		findStacks,
		rotateToFront,
		stackByMember,
		unitsOf,
		type ListUnit,
		type Stack,
		type StackMember
	} from '$lib/shared/stacks';
	import StackStrip from './stack-strip.svelte';
	import StackOutsideRow from './stack-outside-row.svelte';
	import type { DashItem, DashKind, DashProject, ItemView } from '$lib/shared/types';
	import { isSavedView, viewKinds } from '$lib/shared/item-views';
	import { listed as inWords, lowerFirstWord } from '$lib/shared/text';
	import {
		matchesCategoryFilter,
		type CategoryFilter,
		type CategoryPin
	} from '$lib/shared/categories';
	import { rowMarks, type RowMark } from '$lib/marks';
	import MarkFilter from './marks/mark-filter.svelte';
	import KindSelect from './kind-select.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as ContextMenu from '$lib/components/ui/context-menu';
	import DashRow from './dash-row.svelte';
	import DashTableRow from './dash-table-row.svelte';
	import LayoutOffer from './layout-offer.svelte';
	import { palette } from '$lib/palette.svelte';
	import AppMenu from './app-menu.svelte';
	import { openOnGitHub } from '$lib/recheck';
	import { peek, type PeekPage, type PeekTarget } from '$lib/peek.svelte';
	import { keepHeldRow } from '$lib/shared/held-row';
	import { swipeSide } from '$lib/swipe-sides';
	import { cn } from '$lib/utils';
	import { phoneWidth, touchScreen, wideScreen } from '$lib/viewport';
	import SwipeRow from './swipe-row.svelte';
	import BulkBar from './bulk-bar.svelte';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import Check from '@lucide/svelte/icons/check';
	import FunnelX from '@lucide/svelte/icons/funnel-x';
	import Link from '@lucide/svelte/icons/link';
	import SearchX from '@lucide/svelte/icons/search-x';
	import EmptyState from './empty-state.svelte';
	import GroupedList from './grouped-list.svelte';
	import HiddenButton from './hidden-button.svelte';
	import IconButton from './icon-button.svelte';
	import ListStatus from './list-status.svelte';
	import Notice from './notice.svelte';
	import Peek from './peek.svelte';
	import RetryButton from './retry-button.svelte';
	import RowsSkeleton from './rows-skeleton.svelte';

	let {
		view,
		answer,
		query,
		updatedAt,
		problem = null,
		onrefresh,
		onchange
	}: {
		view: ItemView;
		answer: ItemsResponse | undefined;
		query: CreateQueryResult<ItemsResponse>;
		updatedAt: number | null;
		problem?: string | null;
		onrefresh: () => Promise<unknown>;
		onchange: (patch: Partial<ItemView>, message?: string) => void;
	} = $props();
	const PREFETCH_AFTER_MS = 500;
	const saved = $derived(isSavedView(view));
	type Showing = DashKind | 'both';
	const showingOptions = (v: ItemView): Showing[] => {
		const kinds = viewKinds(v);
		return kinds.length > 1 ? [...kinds, 'both'] : kinds;
	};
	const showingKey = (id: string) => `hush:view-kind:${id}`;
	function readShowing(v: ItemView): Showing {
		const options = showingOptions(v);
		const asked = isSavedView(v) ? localStorage.getItem(showingKey(v.id)) : null;
		const everythingItFinds = options.includes('both') ? 'both' : options[0];
		return options.find((k) => k === asked) ?? everythingItFinds ?? 'pr';
	}
	let showing = $state<Showing>(readShowing(untrack(() => view)));
	function show(next: Showing) {
		showing = next;
		if (saved) localStorage.setItem(showingKey(view.id), next);
	}
	const kinds = $derived<DashKind[]>(showing === 'both' ? viewKinds(view) : [showing]);
	const NOUNS: Record<Showing, string> = {
		pr: 'pull requests',
		issue: 'issues',
		both: 'pull requests or issues'
	};
	const nouns = $derived(NOUNS[showing]);

	const me = createQuery(meQuery);
	const rows = $derived((answer?.rows ?? []).filter((row) => kinds.includes(row.kind)));
	const projectsRead = $derived(answer?.projects ?? []);
	const summary = $derived(answer?.views.find((v) => v.id === view.id));
	const health = $derived(summary?.health ?? []);
	const errors = $derived([...new Set(health.flatMap((source) => source.error ?? []))]);
	const failed = $derived(errors.some((error) => !tokenHelp(error)));
	const isFirstRead = $derived(!!answer && awaitsFirstRead(answer, view.id));
	const pageOpenedAt = Date.now();
	const revalidatingAfterOpen = $derived(query.isFetching && query.dataUpdatedAt < pageOpenedAt);
	let refreshing = $state(false);
	let categoryFilter = $state<CategoryFilter[]>([]);
	let showSnoozed = $state(false);
	let selectedId = $state<string | null>(null);
	const DEFAULT_COLLAPSED = new Set(['drafts']);
	const collapsedKey = $derived(`hush:collapsed:${view.id}:${view.groupBy}`);
	function readCollapsed(key: string): Record<string, boolean> {
		try {
			return JSON.parse(localStorage.getItem(key) ?? '{}');
		} catch {
			return {};
		}
	}
	let collapsedChoice = $derived(readCollapsed(collapsedKey));
	const isCollapsed = (key: string) => collapsedChoice[key] ?? DEFAULT_COLLAPSED.has(key);
	function setCollapsed(key: string, value: boolean) {
		collapsedChoice = { ...collapsedChoice, [key]: value };
		localStorage.setItem(collapsedKey, JSON.stringify(collapsedChoice));
	}
	const sel = new Selection();

	const categoryGroups = $derived(me.data?.settings.categoryGroups ?? []);

	const marksFor = (i: DashItem): RowMark[] => rowMarks(i.categories, me.data?.settings);

	const inView = (i: DashItem) => inSavedView(i, view);
	const visibleItems = $derived(rows.filter((i) => !i.dismissed && inView(i)));
	const inShownPopulation = (i: DashItem) => inViewPopulation(i, view, showSnoozed);
	const shownPopulation = $derived(rows.filter(inShownPopulation));
	const categoryCount = (filter: CategoryFilter) =>
		shownPopulation.filter((i) => matchesCategoryFilter(i.categories, filter, categoryGroups))
			.length;
	const hiddenPartsOf = (i: DashItem) => me.data?.settings.rows[i.kind] ?? [];
	const tableLayout = $derived(me.data?.settings.rowLayout === 'table');
	const tableColumns = $derived(me.data?.settings.tableColumns ?? []);
	const swipes = $derived(me.data?.settings.swipe.dash);

	const snoozedCount = $derived(rows.filter((i) => i.dismissed && inView(i)).length);
	const unreadCount = $derived(visibleItems.filter((i) => i.unread).length);

	const peekOwner = $derived(`view:${view.id}:${showing}`);
	const owns = $derived(peek.owner === peekOwner);
	let filteredBefore: DashItem[] = [];
	const filtered = $derived.by(() => {
		const listed = viewPopulation(rows, view, categoryGroups, categoryFilter, showSnoozed);
		return keepHeldRow(
			listed,
			untrack(() => filteredBefore),
			peek.owner === peekOwner && selectedId === peek.heldId ? peek.heldId : null
		);
	});
	$effect.pre(() => {
		filteredBefore = filtered;
	});
	const heldOutOfKeyboardOrder = (id: string | null) =>
		id !== null && id === peek.heldId && owns && filtered.some((i) => i.id === id);

	const groupBy = $derived(view.groupBy);
	const population = $derived(
		JSON.stringify([showing, showSnoozed, categoryFilter, hides(view, 'closed')])
	);
	const projects = $derived<DashProject[]>(projectsHolding(visibleItems, projectsRead, groupBy));
	const noProjectAccess = $derived(!!me.data && projectAccessOf(me.data.scopes ?? []) === 'none');
	const groupByChoices = $derived(
		groupByOptions(categoryGroups, projects, !!view.sections?.length)
	);
	const editPath = $derived(saved ? `/settings/views#view-${view.id}` : null);
	const groupByName = $derived(groupByLabel(groupBy, categoryGroups, projectsRead));
	const sections = $derived(
		savedViewSections(
			filtered,
			view,
			{
				me: me.data?.login ?? '',
				categoryGroups,
				projects: answer?.projects,
				sections: view.sections
			},
			kinds
		)
	);

	let stackFront = $state<Record<string, string>>({});
	let rotationDirection = $state(0);
	let peekedOutsideKey = $state<string | null>(null);

	const stacks = $derived(
		kinds.includes('pr')
			? findStacks(
					sections
						.filter((section) => section.key !== CLOSED_SECTION)
						.flatMap((section) => section.items)
				)
			: []
	);
	const stackOf = $derived(stackByMember(stacks));
	const rotated = (s: Stack) => rotateToFront(s, stackFront[s.bottomKey]);
	const inListMembers = (members: StackMember[]) =>
		members.flatMap((m) => (m.itemInList ? [m.itemInList] : []));
	const itemsOfUnit = (u: ListUnit) => (u.stack ? inListMembers(rotated(u.stack)) : [u.item]);
	const visibleItemOfUnit = (u: ListUnit) => itemsOfUnit(u).slice(0, 1);

	const listed = $derived(
		sections.map((section) => {
			const rows = unitsOf(section.items, stackOf);
			return { ...section, rows, items: rows.flatMap(itemsOfUnit) };
		})
	);

	/** Keyboard order: only rows in open sections. */
	const navigable = $derived(
		listed.flatMap((section) =>
			isCollapsed(section.key) ? [] : section.rows.flatMap(visibleItemOfUnit)
		)
	);
	const order = $derived(navigable.map((i) => i.id));
	const selectedIndex = $derived(navigable.findIndex((i) => i.id === selectedId));
	const itemsById = $derived(new Map((answer?.rows ?? []).map((i) => [i.id, i])));
	const byId = (id: string) => itemsById.get(id);

	// --- Peek: one panel for the app (lib/peek.svelte.ts); follows the cursor while this page
	// owns it ------------------------------------------------------------------------------
	const peekOpen = $derived(peek.owner !== null);
	// Read the cursor row even while not owned: a derived whose dependencies change between runs
	// (only `owns` while not owned) missed later cursor moves.
	const peekedOutsideMember = $derived.by(() => {
		const key = peekedOutsideKey;
		if (!owns || !key) return null;
		const m = stackOf.get(key)?.membersBottomFirst.find((x) => x.key === key);
		return m && !m.itemInList ? m : null;
	});
	const peekItem = $derived.by(() => {
		const row =
			navigable[selectedIndex] ??
			(heldOutOfKeyboardOrder(selectedId) ? filtered.find((i) => i.id === selectedId) : null) ??
			null;
		return owns && !peekedOutsideMember ? row : null;
	});
	const peekCurrentKey = $derived(peekedOutsideMember?.key ?? peekItem?.id ?? null);
	let page = $state<HTMLElement>();
	const cursorPlace = $derived.by(() => {
		const section = listed.find(({ items }) => items.some((i) => i.id === selectedId));
		const cursor = peekedOutsideMember?.key ?? selectedId;
		return [population, groupBy, tableLayout, section?.key, cursor].join();
	});
	$effect(() => {
		void cursorPlace;
		page?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
	});
	const nextInList = $derived(owns ? navigable[selectedIndex + 1] : undefined);
	const nextInListId = $derived(nextInList?.id);
	$effect(() => {
		if (!nextInListId) return;
		const timer = setTimeout(
			() => nextInList && queryClient.prefetchQuery(peekQuery(nextInList.repo, nextInList.number)),
			PREFETCH_AFTER_MS
		);
		return () => clearTimeout(timer);
	});
	const peekedId = $derived(peekItem?.id);
	$effect(() => {
		const id = peekedId;
		if (id) untrack(() => peekItem?.unread && markItemsSeen([id]));
	});
	$effect(() => {
		void showing;
		untrack(() => {
			categoryFilter = [];
			selectedId = null;
			sel.clear();
		});
	});
	// Back on the page that owns the peek (after another tab): the cursor goes to the item it
	// shows. Not when this page just took the peek over: then the cursor is where you chose.
	let restoredFor: string | null = null;
	$effect(() => {
		const id = untrack(() => peek.target?.id);
		if (!owns) return void (restoredFor = null);
		if (restoredFor === peekOwner || !answer) return;
		restoredFor = peekOwner;
		if (!id) return;
		untrack(() => {
			if (byId(id) && stackOf.has(id)) revealInStack(id);
			if (navigable.some((i) => i.id === id) || stackOf.has(id)) selectedId = id;
		});
	});
	/** This page takes the peek over, on the cursor row. */
	function take() {
		restoredFor = peekOwner;
		peek.claim(peekOwner);
	}
	// While this page owns it, the peek shows the cursor row, with this page's actions. It closes
	// when no row is left.
	$effect(() => {
		const i = peekItem;
		const outside = peekedOutsideMember;
		if (!owns || !answer) return;
		untrack(() => {
			if (outside) {
				peek.target = {
					id: outside.key,
					repo: outside.repo,
					number: outside.number,
					title: outside.title,
					url: outside.url
				};
				return;
			}
			peek.releaseUnlessOn(i?.id ?? null);
			if (!i) return peek.close();
			peek.target = {
				id: i.id,
				repo: i.repo,
				number: i.number,
				title: i.title,
				url: i.url,
				item: i
			};
		});
	});
	$effect(() => {
		if (!owns) return;
		peek.page = peekPage;
		return () => {
			if (peek.page === peekPage) peek.page = null;
		};
	});
	const peekPage: PeekPage = {
		header: peekHeader,
		footer: peekFooter,
		get place() {
			return selectedIndex < 0 ? null : { position: selectedIndex + 1, size: navigable.length };
		},
		move: (step) => move(step)
	};
	/** Show an item in the peek (this page takes it over). */
	function peekThis(i: DashItem) {
		peekedOutsideKey = null;
		revealInStack(i.id);
		selectedId = i.id;
		take();
	}

	function revealInStack(id: string) {
		const stack = stackOf.get(id);
		if (stack) stackFront[stack.bottomKey] = id;
	}

	const cursorIsIn = (stack: Stack) => !!selectedId && stackOf.get(selectedId) === stack;
	const positionIn = (stack: Stack, key: string) =>
		stack.membersBottomFirst.findIndex((m) => m.key === key);

	const placeIn = (stack: Stack, key: string) => ({
		position: positionIn(stack, key) + 1,
		size: stack.membersBottomFirst.length
	});

	function showStackMember(stack: Stack, m: StackMember, direction: number) {
		rotationDirection = direction;
		stackFront[stack.bottomKey] = m.key;
		if (m.itemInList) {
			peekedOutsideKey = null;
			selectedId = m.itemInList.id;
			if (peekOpen && !owns) take();
			return;
		}
		if (!cursorIsIn(stack)) selectedId = inListMembers(rotated(stack))[0]?.id ?? selectedId;
		peekedOutsideKey = m.key;
		take();
	}

	function stepStack(direction: 1 | -1) {
		const key = peek.target?.id ?? selectedId;
		const stack = key ? stackOf.get(key) : undefined;
		if (!stack || !key) return;
		const next = stack.membersBottomFirst[positionIn(stack, key) + direction];
		if (!next) return;
		const home = sections.find((section) => section.items.some((i) => stackOf.get(i.id) === stack));
		if (home) setCollapsed(home.key, false);
		showStackMember(stack, next, direction);
	}

	function pickInStrip(stack: Stack, m: StackMember) {
		const from = peekCurrentKey ? positionIn(stack, peekCurrentKey) : 0;
		showStackMember(stack, m, Math.sign(positionIn(stack, m.key) - from));
	}

	function peekOutside(stack: Stack, m: StackMember) {
		contextOpen = false;
		closeRowMenus();
		sel.clear();
		if (!cursorIsIn(stack)) selectedId = inListMembers(rotated(stack))[0]?.id ?? selectedId;
		if (opensFullPage) return goto(itemPagePath(m.repo, m.number, 'pr'));
		peekedOutsideKey = m.key;
		take();
	}

	const rotationSlide = (offsetSign: number) => ({
		easing: easeOut,
		duration: offsetSign ? unlessCalm(BASE_MS) : 0,
		css: (t: number, u: number) => `transform: translateY(${offsetSign * u * 100}%); opacity: ${t}`
	});
	const rotateIn = (_node: Element, direction: number) => rotationSlide(-direction);
	const rotateOut = (_node: Element, direction: number) => rotationSlide(direction);

	// --- Everything else --------------------------------------------------------------
	let lastCursorIndex = 0;
	$effect(() => {
		if (selectedIndex >= 0) lastCursorIndex = selectedIndex;
	});
	$effect(() => {
		if (!navigable.some((i) => i.id === selectedId) && !heldOutOfKeyboardOrder(selectedId)) {
			const stack = selectedId ? stackOf.get(selectedId) : undefined;
			const standIn = stack && navigable.find((i) => stackOf.get(i.id) === stack);
			const rowThatTookItsPlace = navigable[Math.min(lastCursorIndex, navigable.length - 1)];
			selectedId = standIn?.id ?? rowThatTookItsPlace?.id ?? null;
		}
		untrack(() => sel.prune(order));
	});

	async function refresh() {
		refreshing = true;
		await attempt(onrefresh);
		refreshing = false;
	}

	// (After the effect above, which resets the cursor when the page opens.)
	// The command palette chose an item on this dashboard: show it (clear filters, open its
	// group) and peek it.
	$effect(() => {
		const r = palette.peekRequest;
		if (r?.view !== view.id) return;
		if (!kinds.includes(r.kind)) {
			if (viewKinds(view).includes(r.kind)) untrack(() => (showing = r.kind));
			return;
		}
		if (!answer) return;
		const item = byId(r.id);
		untrack(() => {
			palette.peekRequest = null;
			if (!item) return;
			categoryFilter = [];
			showSnoozed = !!item.dismissed;
			sel.clear();
			peekedOutsideKey = null;
			const lead = stackOf.get(item.id)?.mostUrgentInList ?? item;
			const home = sections.find((section) => section.items.some((x) => x.id === lead.id));
			if (home) setCollapsed(home.key, false);
			revealInStack(item.id);
			selectedId = item.id;
			take();
		});
	});

	const countIn = (k: DashKind) =>
		(answer?.rows ?? []).filter(
			(i) => i.kind === k && i.views.includes(view.id) && inShownPopulation(i)
		).length;

	const hidden = $derived(
		summary && !showSnoozed ? hiddenIn(summary.hidden, kinds) : { kinds: [], inWords: '' }
	);
	function showHidden() {
		const names = hidden.kinds.map((kind) => lowerFirstWord(HIDDEN_LABELS[kind]));
		onchange(
			{ hide: withHidden(view, hidden.kinds, false) },
			`${view.name} now shows ${inWords(names, 'and')}`
		);
	}

	function pinCategory(ids: string[], categoryPin: CategoryPin) {
		sel.drop(ids);
		return pinItems(ids, categoryPin, categoryGroups);
	}

	function leaveRows(ids: string[]) {
		const leaving = new Set(ids);
		if (selectedId && leaving.has(selectedId)) {
			const below = navigable.slice(Math.max(0, selectedIndex));
			selectedId = below.find((i) => !leaving.has(i.id))?.id ?? null;
		}
		sel.drop(ids);
	}

	function toggleMute(ids: string[]) {
		leaveRows(ids);
		return toggleMuteItems(ids);
	}

	function snooze(ids: string[], choice: SnoozeChoice) {
		leaveRows(ids);
		return snoozeItems(ids, choice);
	}

	function unsnooze(ids: string[]) {
		leaveRows(ids);
		return unsnoozeItems(ids);
	}

	const markAllRead = () =>
		setItemsRead(
			visibleItems.filter((i) => i.unread).map((i) => i.id),
			true
		);

	function open(i: DashItem, url: string) {
		openOnGitHub(url);
		markItemsSeen([i.id]);
	}

	const copyItemLinks = (ids: string[]) => copyLinks(ids.flatMap((id) => byId(id)?.url ?? []));

	const selected = $derived(navigable.filter((i) => sel.has(i.id)));
	const peekCoversTheList = $derived(peekOpen && !wideScreen.current);
	const selectedInSight = $derived(peekCoversTheList ? [] : selected);
	const target = (cursor: DashItem | undefined) =>
		listTarget(peek.target, cursor, selectedInSight, byId);

	// The list is the right-click menu's trigger, so a click on a row is not "outside" the
	// menu: close it here.
	let contextOpen = $state(false);
	function onRowClick(e: MouseEvent, i: DashItem) {
		contextOpen = false;
		closeRowMenus();
		if (e.currentTarget instanceof HTMLElement) e.currentTarget.focus({ preventScroll: true });
		if (sel.click(e, i.id, order, selectedId)) return;
		sel.clear();
		peekedOutsideKey = null;
		selectedId = i.id;
		if (opensFullPage) openFullPage(i);
		else take();
	}

	const opensFullPage = $derived(me.data?.settings.openItems === 'page');
	const openFullPage = (i: DashItem) => goto(itemPagePath(i.repo, i.number, i.kind));

	function onToggle(e: MouseEvent, i: DashItem) {
		if (e.shiftKey) sel.range(order, i.id, selectedId);
		else sel.toggle(i.id);
		selectedId = i.id;
	}

	function move(delta: number, extend = false) {
		if (!navigable.length) return;
		peekedOutsideKey = null;
		if (extend && selectedId) sel.ids.add(selectedId);
		const n =
			selectedIndex < 0 ? 0 : Math.min(Math.max(selectedIndex + delta, 0), navigable.length - 1);
		selectedId = navigable[n].id;
		if (extend) sel.ids.add(selectedId);
		// Moving with the peek open shows the new row there (this page takes the peek over).
		if (peekOpen && !owns) take();
	}

	function onKey(e: KeyboardEvent) {
		if (ignoreKey(e) || keyActivatesFocusedControl(e)) return;
		const row = navigable[selectedIndex];
		const { inView, itemInView, items, urls } = target(row);
		const openInView = (url: string) => {
			openOnGitHub(url);
			if (itemInView) markItemsSeen([itemInView.id]);
		};
		const views = me.data?.settings.views ?? [];
		const options = showingOptions(view);
		runCommand(e, VIEW_SCOPES, {
			'list.next': () => move(1),
			'list.prev': () => move(-1),
			'list.peek': () => (peekOpen ? peek.close() : row && take()),
			'list.escape': () => (selectedInSight.length ? sel.clear() : peek.close()),
			'list.refresh': refresh,
			'dash.stackUp': () => stepStack(1),
			'dash.stackDown': () => stepStack(-1),
			...(!peekCoversTheList && {
				'list.extendNext': () => move(1, true),
				'list.extendPrev': () => move(-1, true),
				'list.select': () => row && sel.toggle(row.id),
				'list.selectAll': () => sel.all(order),
				'dash.showSnoozed': () => (showSnoozed = !showSnoozed),
				'dash.kind': () =>
					options.length > 1 && show(options[(options.indexOf(showing) + 1) % options.length]),
				...Object.fromEntries(
					views.slice(0, 9).map(({ id }, n) => [`dash.view.${n + 1}`, () => goto(`/v/${id}`)])
				)
			}),
			...(inView && {
				'list.open': () => openInView(itemInView?.actionUrl ?? inView.url),
				'list.openGitHub': () => openInView(inView.url),
				'list.fullPage': () => goto(itemPagePathFromGitHubUrl(inView.url) ?? inView.url),
				'list.copy': () => copyLinks(urls),
				...itemKeys(items, actions)
			})
		});
	}

	// --- Right-click menu: one menu for the whole list --------------------------------
	let menuIds = $state<string[]>([]);
	function onContextMenu(e: MouseEvent) {
		const id = (e.target as Element).closest<HTMLElement>('[data-row-id]')?.dataset.rowId;
		if (!id) {
			e.preventDefault();
			return;
		}
		// Right-click inside the selection acts on all of it; elsewhere, on that row only.
		if (!sel.has(id)) {
			sel.clear();
			selectedId = id;
		}
		menuIds = selected.length ? selected.map((i) => i.id) : [id];
	}

	// Menus and ⌘K commands (see item-commands.ts) read the dashboard through this context.
	const actions: ListContext = {
		get showSnoozed() {
			return showSnoozed;
		},
		get unreadCount() {
			return unreadCount;
		},
		get view() {
			return view;
		},
		get editPath() {
			return editPath;
		},
		change: (patch) => onchange(patch),
		get order() {
			return order;
		},
		get menu() {
			return me.data?.settings.menus.dash;
		},
		get categoryGroups() {
			return categoryGroups;
		},
		get groupByChoices() {
			return groupByChoices;
		},
		pinCategory,
		sel,
		byId,
		peek: peekThis,
		open,
		openGitHub: (id) => {
			const item = byId(id);
			if (item) open(item, item.url);
		},
		toggleMute,
		copyLinks: copyItemLinks,
		refresh,
		toggleShowSnoozed: () => (showSnoozed = !showSnoozed),
		snooze,
		unsnooze,
		setRead: setItemsRead,
		markAllRead
	};
	const menuFor = (ids: string[]) => listMenu(actions, ids);
	$effect(() =>
		palette.register(() => {
			const row = touchScreen.current ? undefined : navigable[selectedIndex];
			return listCommands(
				actions,
				target(row).items.map((i) => i.id)
			);
		})
	);
</script>

<svelte:window onkeydown={onKey} />

<main bind:this={page} data-page class="mx-auto max-w-4xl px-1 pt-2 pb-24 sm:pt-3">
	<div class="mb-1 flex h-9 items-center justify-between gap-2 pr-1.5 pl-1">
		<ListStatus
			updatedAt={isFirstRead ? null : updatedAt}
			updating={refreshing || revalidatingAfterOpen || query.isPlaceholderData}
			{problem}
			onrefresh={refresh}
		/>
		<div class="flex items-center gap-controls">
			<HiddenButton
				count={snoozedCount}
				active={showSnoozed}
				onclick={() => (showSnoozed = !showSnoozed)}
			/>
			<DisplayMenu
				{view}
				{groupByName}
				{groupByChoices}
				{editPath}
				{noProjectAccess}
				onchange={(patch) => onchange(patch)}
			/>
			<KindSelect
				kinds={viewKinds(view)}
				shown={kinds}
				count={answer ? countIn : undefined}
				onchange={(next) => show(next.length > 1 ? 'both' : next[0])}
			/>
			<MarkFilter groups={categoryGroups} count={categoryCount} bind:value={categoryFilter} />
		</div>
	</div>

	{#if query.isError}
		<Notice tone="bad" title="Could not load {nouns}" class="mx-3 mb-3">
			{query.error.message}
			{#snippet actions()}<RetryButton {query} size="xs" />{/snippet}
		</Notice>
	{/if}
	{#each errors as err (err)}
		{@const help = tokenHelp(err)}
		<!-- A known token limit is advice, not a failure: the other results are all here. You can
		     hide advice for good (per note); a failed search always shows. -->
		{#if !help}
			<Notice tone="bad" title="A search failed" class="mx-3 mb-3">{err}</Notice>
		{:else if !dismissedNotes.keys.includes(help.title)}
			<Notice title={help.title} class="mx-3 mb-3">
				{help.body}
				{#snippet actions()}
					<Button size="xs" variant="outline" href="/settings/account#token"
						>GitHub access settings</Button
					>
					<Button size="xs" variant="ghost" onclick={() => dismissNote(help.title)}
						>Don't show again</Button
					>
				{/snippet}
			</Notice>
		{/if}
	{/each}
	{#if summary?.skipped}
		<p class="mb-2 px-3 text-xs text-signal-warn">{summary.skipped}</p>
	{/if}

	{#if query.isPending || (isFirstRead && !filtered.length)}
		<RowsSkeleton table={tableLayout} />
	{:else}
		<ContextMenu.Root bind:open={contextOpen}>
			<ContextMenu.Trigger disabled={touchScreen.current}>
				{#snippet child({ props })}
					<div
						{...props}
						class={cn('transition-opacity duration-150', query.isPlaceholderData && 'opacity-50')}
						aria-busy={query.isPlaceholderData}
						oncontextmenucapture={onContextMenu}
					>
						<GroupedList
							groups={listed}
							{groupBy}
							{population}
							label={view.name || 'Search results'}
							isClosed={isCollapsed}
							ontoggle={(key) => setCollapsed(key, !isCollapsed(key))}
							{empty}
						>
							{#snippet row({ stack, item })}
								{#if stack}{@render stackRow(stack)}{:else}{@render itemRow(item)}{/if}
							{/snippet}
						</GroupedList>
					</div>
				{/snippet}
			</ContextMenu.Trigger>
			<ContextMenu.Content side={phoneWidth.current ? 'bottom' : 'right'} class="w-64">
				<AppMenu entries={menuFor(menuIds)} kind="context" />
			</ContextMenu.Content>
		</ContextMenu.Root>
		{#if listed.length && hidden.inWords}
			<p class="px-3 text-xs text-pretty text-muted-foreground">{@render whatIsHidden()}</p>
		{/if}
	{/if}
</main>

<LayoutOffer listLength={navigable.length} />

<BulkBar items={selected} {actions} onclear={() => sel.clear()} />

{#snippet empty()}
	{#if categoryFilter.length && shownPopulation.length}
		<EmptyState icon={FunnelX} title="Nothing in these categories">
			{#snippet action()}
				<Button variant="outline" size="sm" onclick={() => (categoryFilter = [])}
					>Show every category</Button
				>
			{/snippet}
		</EmptyState>
	{:else if answer && showSnoozed}
		<EmptyState icon={AlarmClock} title="Nothing is snoozed or muted" />
	{:else if answer && !failed && saved}
		<EmptyState icon={Check} title="All quiet" drawn>
			No open {nouns} in {view.name}.
			{#if hidden.inWords}
				{@render whatIsHidden()}
			{:else}
				<a class="text-link" href={editPath}>Edit its searches</a>
			{/if}
		</EmptyState>
	{:else if answer && !failed}
		<EmptyState
			icon={SearchX}
			title="Nothing found"
			action={snoozedCount ? showHiddenMatches : undefined}
		>
			No {nouns} match this search.
		</EmptyState>
	{/if}
{/snippet}

{#snippet whatIsHidden()}
	This view hides {hidden.inWords}.
	<button type="button" class="text-link" onclick={showHidden}>Show</button>
{/snippet}

{#snippet showHiddenMatches()}
	<Button variant="outline" size="sm" onclick={() => (showSnoozed = true)}
		>Show {snoozedCount} snoozed or muted</Button
	>
{/snippet}

{#snippet itemRow(i: DashItem, stack?: Stack)}
	<SwipeRow left={swipeSide(swipes?.left, i, actions)} right={swipeSide(swipes?.right, i, actions)}>
		{@const rowProps = {
			item: i,
			marks: marksFor(i),
			selected: i.id === selectedId && !peekedOutsideMember,
			checked: sel.has(i.id),
			selecting: sel.size > 0,
			actions,
			onopen: open,
			onrowclick: (e: MouseEvent) => onRowClick(e, i),
			ontoggle: (e: MouseEvent) => onToggle(e, i),
			menu: () => menuFor([i.id]),
			stack: stack && placeIn(stack, i.id)
		}}
		{#if tableLayout}
			<DashTableRow {...rowProps} columns={tableColumns} />
		{:else}
			<DashRow {...rowProps} hidden={hiddenPartsOf(i)} />
		{/if}
	</SwipeRow>
{/snippet}

{#snippet stackMember(stack: Stack, m: StackMember)}
	{#if m.itemInList}
		{@render itemRow(m.itemInList, stack)}
	{:else}
		<StackOutsideRow
			member={m}
			place={placeIn(stack, m.key)}
			table={tableLayout}
			selected={peekedOutsideMember?.key === m.key || (cursorIsIn(stack) && !peekedOutsideMember)}
			onclick={() => peekOutside(stack, m)}
		/>
	{/if}
{/snippet}

{#snippet stackRow(stack: Stack)}
	{@const front = rotated(stack)[0]}
	<div class="grid grid-cols-[minmax(0,1fr)] overflow-y-clip *:min-w-0 *:[grid-area:1/1]">
		{#key front.key}
			<div in:rotateIn={rotationDirection} out:rotateOut={rotationDirection}>
				{@render stackMember(stack, front)}
			</div>
		{/key}
	</div>
{/snippet}

{#snippet peekHeader(target: PeekTarget)}
	{@const stack = stackOf.get(target.id)}
	{#if stack}
		<StackStrip {stack} currentKey={target.id} onpick={(m) => pickInStrip(stack, m)} />
	{/if}
	{#if !target.item}
		<p class="border-b border-hairline px-4 py-2.5 text-ui text-muted-foreground">
			Not in this list. It is in the same stack as the PRs around it.
		</p>
	{/if}
{/snippet}

{#snippet peekFooter(i: DashItem)}
	{#if !selectedInSight.length}
		{#if inYourViews(i)}<SnoozeButton items={[i]} {actions} />{/if}
		<IconButton
			icon={Link}
			label="Copy link"
			command="list.copy"
			onclick={() => copyItemLinks([i.id])}
		/>
	{/if}
{/snippet}

<Peek />
