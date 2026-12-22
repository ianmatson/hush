<script lang="ts">
	import { closeRowMenus } from '$lib/row-menus.svelte';
	import { untrack } from 'svelte';
	import {
		VIEW_KEY_SCOPES,
		dashCommands,
		dashMenu,
		type DashActionContext
	} from '$lib/dash-actions';
	import {
		UNTIL_NEW_ACTIVITY,
		copyLinks,
		markItemsSeen,
		pinItems,
		setItemsRead,
		snoozeItems,
		toggleItemsRead,
		toggleMuteItems,
		unsnoozeItems
	} from '$lib/item-actions';
	import type { SnoozeChoice } from '$lib/shared/item-snooze';
	import { untilTomorrow } from '$lib/snooze-menu';
	import SnoozeButton from './snooze-button.svelte';
	import ShortcutsDialog from '$lib/components/app/shortcuts-dialog.svelte';
	import { LIST_MOUSE, shortcutsFor } from '$lib/shortcuts';
	import { commandFor, ignoreKey, keyActivatesFocusedControl, keysOf } from '$lib/keys.svelte';
	import { itemPagePath } from '$lib/shared/item-page';
	import { goto } from '$app/navigation';
	import { flipGroup, flipInGroup, recordPlacesInGroups } from '$lib/group-flip';
	import { fade } from 'svelte/transition';
	import { BASE_MS, FAST_MS, easeOut, fold, rise, unlessCalm } from '$lib/motion';
	import { toast } from 'svelte-sonner';
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { itemsQuery, keys, queryClient } from '$lib/queries';
	import { applySettings } from '$lib/save-settings';
	import { dismissNote, dismissedNotes } from '$lib/dismissed-notes.svelte';
	import { Selection } from '$lib/selection.svelte';
	import { listKeyboardTarget } from '$lib/list-keyboard-target';
	import { tokenHelp } from '$lib/token-help';
	import { sortOfView } from '$lib/shared/sorting';
	import {
		inSavedView,
		inViewPopulation,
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
	import { closedSectionLabel, keepsClosed } from '$lib/shared/closed-items';
	import { projectAccessOf, statusColor } from '$lib/shared/projects';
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
	import type {
		DashItem,
		DashKind,
		DashProject,
		GroupBy,
		ItemView,
		ViewSort
	} from '$lib/shared/types';
	import { viewKinds } from '$lib/shared/item-views';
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
	import { meQuery } from '$lib/queries';
	import { openOnGitHub } from '$lib/recheck';
	import { peek, type PeekPage, type PeekTarget } from '$lib/peek.svelte';
	import { keepHeldRow } from '$lib/shared/held-row';
	import SwipeRow, { type SwipeSide } from './swipe-row.svelte';
	import BulkBar from './bulk-bar.svelte';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off';
	import BellOff from '@lucide/svelte/icons/bell-off';
	import Mail from '@lucide/svelte/icons/mail';
	import MailOpen from '@lucide/svelte/icons/mail-open';
	import Check from '@lucide/svelte/icons/check';
	import FunnelX from '@lucide/svelte/icons/funnel-x';
	import Link from '@lucide/svelte/icons/link';
	import EmptyState from './empty-state.svelte';
	import IconButton from './icon-button.svelte';
	import ListStatus from './list-status.svelte';
	import Notice from './notice.svelte';
	import Peek from './peek.svelte';
	import RowsSkeleton from './rows-skeleton.svelte';
	import SectionHeader from './section-header.svelte';
	import Tip from './tip.svelte';
	import ToolbarButton from './toolbar-button.svelte';

	let { view }: { view: ItemView } = $props();
	type Showing = DashKind | 'both';
	const showingOptions = (v: ItemView): Showing[] => {
		const kinds = viewKinds(v);
		return kinds.length > 1 ? [...kinds, 'both'] : kinds;
	};
	const showingKey = (id: string) => `hush:view-kind:${id}`;
	function readShowing(v: ItemView): Showing {
		const options = showingOptions(v);
		const asked = localStorage.getItem(showingKey(v.id));
		const everythingItFinds = options.includes('both') ? 'both' : options[0];
		return options.find((k) => k === asked) ?? everythingItFinds ?? 'pr';
	}
	let showing = $state<Showing>(readShowing(untrack(() => view)));
	function show(next: Showing) {
		showing = next;
		localStorage.setItem(showingKey(view.id), next);
	}
	const kinds = $derived<DashKind[]>(showing === 'both' ? viewKinds(view) : [showing]);
	const noun = $derived(
		showing === 'both' ? 'pull requests and issues' : showing === 'pr' ? 'pull requests' : 'issues'
	);
	const FLIP = { duration: BASE_MS, easing: easeOut };
	const LIST_SWAP = { duration: FAST_MS, easing: easeOut };
	const EMPTY_LIST_FALLBACK_MS = BASE_MS + 100;

	const itemsQ = createQuery(itemsQuery);
	const queryOf = (_kind: DashKind) => itemsQ;
	const me = createQuery(meQuery);
	const data = $derived.by(() => {
		const answer = itemsQ.data;
		if (!answer) return null;
		const summary = answer.views.find((v) => v.id === view.id);
		const health = summary?.health ?? [];
		return {
			items: answer.rows.filter((row) => kinds.includes(row.kind)),
			errors: [...new Set(health.flatMap((source) => source.error ?? []))],
			skipped: summary?.skipped ? [summary.skipped] : [],
			fetchedAt: me.data?.lastPollAt ?? answer.evaluatedAt,
			projects: answer.projects
		};
	});
	const pageOpenedAt = Date.now();
	const fetching = $derived(itemsQ.isFetching);
	const revalidatingAfterOpen = $derived(fetching && itemsQ.dataUpdatedAt < pageOpenedAt);
	const failedKinds = $derived(itemsQ.isError ? kinds.slice(0, 1) : []);
	const kindNoun = (k: DashKind) => (k === 'pr' ? 'pull requests' : 'issues');
	const pending = $derived(itemsQ.isPending);
	const everyKindAnswered = $derived(!!itemsQ.data);
	let refreshing = $state(false);
	let categoryFilter = $state<CategoryFilter[]>([]);
	let showSnoozed = $state(false);
	let selectedId = $state<string | null>(null);
	let helpOpen = $state(false);
	const DEFAULT_COLLAPSED = new Set(['drafts']);
	const collapsedKey = (v: ItemView) => `hush:collapsed:${v.id}:${v.groupBy}`;
	// Collapsed sections are read at once (not after the first paint), and they slide only after
	// you open or close one: a page that loads shows them as they are, with no motion.
	function readCollapsed(v: ItemView): Record<string, boolean> {
		try {
			return JSON.parse(localStorage.getItem(collapsedKey(v)) ?? '{}');
		} catch {
			return {};
		}
	}
	let collapsedChoice = $state<Record<string, boolean>>(readCollapsed(untrack(() => view)));
	const isCollapsed = (key: string) => collapsedChoice[key] ?? DEFAULT_COLLAPSED.has(key);
	function setCollapsed(key: string, value: boolean) {
		collapsedChoice = { ...collapsedChoice, [key]: value };
		localStorage.setItem(collapsedKey(view), JSON.stringify(collapsedChoice));
	}
	let groupMotion = $state(false);
	const sel = new Selection();

	const categoryGroups = $derived(me.data?.settings.categoryGroups ?? []);

	const marksFor = (i: DashItem): RowMark[] => rowMarks(i.categories, me.data?.settings);

	const keepClosed = $derived(keepsClosed(view));
	const closedLabel = $derived(closedSectionLabel(kinds));
	const inView = (i: DashItem) => inSavedView(i, view);
	const visibleItems = $derived((data?.items ?? []).filter((i) => !i.dismissed && inView(i)));
	const inShownPopulation = (i: DashItem) => inViewPopulation(i, view, showSnoozed);
	const shownPopulation = $derived((data?.items ?? []).filter(inShownPopulation));
	const categoryCount = (filter: CategoryFilter) =>
		shownPopulation.filter((i) => matchesCategoryFilter(i.categories, filter, categoryGroups))
			.length;
	const hiddenPartsOf = (i: DashItem) => me.data?.settings.rows[i.kind] ?? [];
	const tableLayout = $derived(me.data?.settings.rowLayout === 'table');
	const tableColumns = $derived(me.data?.settings.tableColumns ?? []);

	const putAside = $derived((data?.items ?? []).filter((i) => i.dismissed && inView(i)));
	const snoozedCount = $derived(putAside.length);
	const unreadCount = $derived(visibleItems.filter((i) => i.unread).length);

	const peekOwner = $derived(`view:${view.id}:${showing}`);
	const owns = $derived(peek.owner === peekOwner);
	let filteredBefore: DashItem[] = [];
	const filtered = $derived.by(() => {
		const listed = viewPopulation(
			data?.items ?? [],
			view,
			categoryGroups,
			categoryFilter,
			showSnoozed
		);
		return keepHeldRow(
			listed,
			untrack(() => filteredBefore),
			peek.owner === peekOwner && selectedId === peek.heldId ? peek.heldId : null
		);
	});
	$effect.pre(() => {
		filteredBefore = filtered;
	});
	let listKept = $state(false);
	let shapeWithRows: string | null = null;
	let outrosRunning = 0;
	function dropEmptyList() {
		if (!filtered.length) listKept = false;
	}
	function outroStarted() {
		outrosRunning++;
	}
	function outroEnded() {
		outrosRunning = Math.max(0, outrosRunning - 1);
		if (!outrosRunning) dropEmptyList();
	}
	function dropEmptyListAfterMissedOutros() {
		outrosRunning = 0;
		dropEmptyList();
	}
	$effect(() => {
		const shape = listShape;
		if (filtered.length) {
			shapeWithRows = shape;
			listKept = true;
			return;
		}
		if (shape !== shapeWithRows) {
			listKept = false;
			return;
		}
		const fallback = setTimeout(dropEmptyListAfterMissedOutros, EMPTY_LIST_FALLBACK_MS);
		return () => clearTimeout(fallback);
	});
	const heldOutOfKeyboardOrder = (id: string | null) =>
		id !== null && id === peek.heldId && owns && filtered.some((i) => i.id === id);

	const groupBy = $derived(view.groupBy);
	const viewSort = $derived(sortOfView(view));
	const listShape = $derived(
		JSON.stringify([showing, showSnoozed, categoryFilter, groupBy, keepClosed])
	);
	const projects = $derived<DashProject[]>(
		projectsHolding(visibleItems, data?.projects ?? [], groupBy)
	);
	const noProjectAccess = $derived(!!me.data && projectAccessOf(me.data.scopes ?? []) === 'none');
	const hasSections = $derived(!!view.sections?.length);
	const groupByChoices = $derived(groupByOptions(categoryGroups, projects, hasSections));
	const editSectionsPath = $derived(`/settings/views#view-${view.id}`);
	const groupByName = $derived(groupByLabel(groupBy, categoryGroups, data?.projects ?? []));
	const sections = $derived(
		savedViewSections(
			filtered,
			view,
			{
				me: me.data?.login ?? '',
				categoryGroups,
				projects: data?.projects,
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
			const units = unitsOf(section.items, stackOf);
			return { ...section, units, items: units.flatMap(itemsOfUnit) };
		})
	);
	let groupsEl = $state<HTMLElement>();
	$effect.pre(() => {
		void listed;
		if (groupsEl) recordPlacesInGroups(groupsEl.children);
	});

	/** Keyboard order: only rows in open sections. */
	const navigable = $derived(
		listed.flatMap((section) =>
			isCollapsed(section.key) ? [] : section.units.flatMap(visibleItemOfUnit)
		)
	);
	const order = $derived(navigable.map((i) => i.id));
	const selectedIndex = $derived(navigable.findIndex((i) => i.id === selectedId));
	const itemsById = $derived(new Map((data?.items ?? []).map((i) => [i.id, i])));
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
	let readByPeek: string | null = null;
	$effect(() => {
		const i = peekItem;
		if (i?.id === readByPeek) return;
		readByPeek = i?.id ?? null;
		if (i?.unread) untrack(() => markItemsSeen([i.id]));
	});
	$effect(() => {
		void showing;
		untrack(() => {
			categoryFilter = [];
			selectedId = null;
			sel.clear();
			groupMotion = false;
		});
	});
	$effect(() => {
		void groupBy;
		untrack(() => {
			groupMotion = false;
			collapsedChoice = readCollapsed(view);
		});
	});
	// Back on the page that owns the peek (after another tab): the cursor goes to the item it
	// shows. Not when this page just took the peek over: then the cursor is where you chose.
	let restoredFor: string | null = null;
	$effect(() => {
		const id = untrack(() => peek.target?.id);
		if (!owns) return void (restoredFor = null);
		if (restoredFor === peekOwner || !data) return;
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
		if (!owns || !data) return;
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
		try {
			await api.sync();
			await queryClient.invalidateQueries({ queryKey: keys.items });
		} catch (err) {
			toast.error((err as Error).message);
		} finally {
			refreshing = false;
		}
	}

	// (After the effect above, which resets the cursor when the page opens.)
	// The command palette chose an item on this dashboard: show it (clear filters, open its
	// group) and peek it.
	$effect(() => {
		const r = palette.peekRequest;
		if (!r || r.page !== 'view' || r.view !== view.id) return;
		if (!kinds.includes(r.kind)) {
			if (viewKinds(view).includes(r.kind)) untrack(() => (showing = r.kind));
			return;
		}
		if (!data) return;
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
		(itemsQ.data?.rows ?? []).filter(
			(i) => i.kind === k && i.views.includes(view.id) && inShownPopulation(i)
		).length;

	const setGroupBy = (by: GroupBy) => by !== view.groupBy && updateView({ groupBy: by });
	const setSort = (sort: ViewSort) => updateView({ sort });
	const setKeepClosed = (on: boolean) => updateView({ keepClosed: on ? undefined : false });

	async function updateView(patch: Partial<ItemView>) {
		const settings = me.data?.settings;
		if (!settings) return;
		const views = settings.views.map((v) => (v.id === view.id ? { ...v, ...patch } : v));
		try {
			await applySettings({ views });
		} catch (err) {
			toast.error((err as Error).message);
		}
	}

	function pinCategory(ids: string[], categoryPin: CategoryPin) {
		sel.clear();
		return pinItems(ids, categoryPin, categoryGroups);
	}

	function leaveRows(set: Set<string>) {
		const after = navigable.slice(Math.max(0, selectedIndex)).find((i) => !set.has(i.id));
		if (selectedId && set.has(selectedId)) selectedId = after?.id ?? null;
		sel.clear();
	}

	function toggleMute(ids: string[]) {
		leaveRows(new Set(ids));
		return toggleMuteItems(ids);
	}

	function snooze(ids: string[], choice: SnoozeChoice) {
		leaveRows(new Set(ids));
		return snoozeItems(ids, choice);
	}

	function unsnooze(ids: string[]) {
		leaveRows(new Set(ids));
		return unsnoozeItems(ids);
	}

	const toggleSnooze = (ids: string[]) =>
		showSnoozed ? unsnooze(ids) : snooze(ids, UNTIL_NEW_ACTIVITY);

	function markAllRead() {
		const ids = visibleItems.filter((i) => i.unread).map((i) => i.id);
		if (!ids.length) return;
		setItemsRead(ids, true);
		toast(`Marked ${ids.length} as read`);
	}

	function open(i: DashItem, url: string) {
		openOnGitHub(url);
		markItemsSeen([i.id]);
	}

	const copyItemLinks = (ids: string[]) => copyLinks(ids.flatMap((id) => byId(id)?.url ?? []));

	const targets = () => sel.targets(order, selectedId);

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
		const cmd = commandFor(e, VIEW_KEY_SCOPES);
		if (!cmd) return;
		const i = navigable[selectedIndex];
		const action = listKeyboardTarget(peek.target, i, targets(), itemsQ.data?.rows ?? []);
		const openTarget = (url: string | undefined) => {
			if (!url || !action.target) return;
			openOnGitHub(url);
			if (action.item) markItemsSeen([action.item.id]);
		};
		const actOnItems = (run: (ids: string[]) => unknown) => {
			if (!action.ids.length) {
				if (peek.target)
					toast('Not in your views', {
						description: 'Snooze, mute, and unread work only for items in your views.'
					});
				return;
			}
			run(action.ids);
		};
		const snoozed = peek.target ? !!action.item?.dismissed : showSnoozed;
		const views = me.data?.settings.views ?? [];
		const options = showingOptions(view);
		// Each command's keys: shared/keymap.ts (and Settings → Keybinds).
		const run: Record<string, () => void> = {
			'list.next': () => move(1),
			'list.prev': () => move(-1),
			'list.extendNext': () => move(1, true),
			'list.extendPrev': () => move(-1, true),
			'list.select': () => i && sel.toggle(i.id),
			'list.selectAll': () => sel.all(order),
			'list.peek': () => (peekOpen ? peek.close() : i && take()),
			'list.escape': () => (peekOpen ? peek.close() : sel.clear()),
			'list.open': () => openTarget(action.actionUrl),
			'list.openGitHub': () => openTarget(action.target?.url),
			'list.fullPage': () => action.fullPagePath && goto(action.fullPagePath),
			'list.copy': () => copyLinks(action.urls),
			'list.refresh': () => refresh(),
			'list.search': () => (palette.open = true),
			'list.help': () => (helpOpen = true),
			'dash.snooze': () =>
				actOnItems((ids) => (snoozed ? unsnooze(ids) : snooze(ids, UNTIL_NEW_ACTIVITY))),
			'dash.snoozeTomorrow': () =>
				!snoozed && actOnItems((ids) => snooze(ids, untilTomorrow().choice)),
			'dash.showSnoozed': () => (showSnoozed = !showSnoozed),
			'dash.mute': () => actOnItems(toggleMute),
			'dash.read': () => actOnItems(toggleItemsRead),
			'dash.stackUp': () => stepStack(1),
			'dash.stackDown': () => stepStack(-1),
			'dash.kind': () =>
				options.length > 1 && show(options[(options.indexOf(showing) + 1) % options.length])
		};
		views.slice(0, 9).forEach((v, n) => (run[`dash.view.${n + 1}`] = () => goto(`/v/${v.id}`)));
		const fn = run[cmd];
		if (fn) {
			e.preventDefault();
			fn();
		}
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
		menuIds = sel.size ? sel.targets(order, id) : [id];
	}

	// Menus and ⌘K commands (see dash-actions.ts) read the dashboard through this context.
	// Swipe actions on touch screens (Settings → General → Swipe actions; shared/swipe.ts).
	function swipeSide(side: 'left' | 'right', i: DashItem): SwipeSide | null {
		switch (me.data?.settings.swipe.dash[side] ?? 'none') {
			case 'snooze':
				return {
					label: i.dismissed ? 'Wake up' : 'Snooze',
					icon: i.dismissed ? AlarmClockOff : AlarmClock,
					tone: 'bg-signal-review text-white',
					leaves: true,
					run: () => (i.dismissed ? unsnooze([i.id]) : snooze([i.id], UNTIL_NEW_ACTIVITY))
				};
			case 'read':
				return {
					label: i.unread ? 'Read' : 'Unread',
					icon: i.unread ? MailOpen : Mail,
					tone: 'bg-primary text-primary-foreground',
					leaves: false,
					run: () => setItemsRead([i.id], !!i.unread)
				};
			case 'mute':
				return {
					label: i.muted ? 'Unmute' : 'Mute',
					icon: BellOff,
					tone: 'bg-muted-foreground text-background',
					leaves: true,
					run: () => toggleMute([i.id])
				};
		}
		return null;
	}

	const actions: DashActionContext = {
		get noun() {
			return noun;
		},
		get showSnoozed() {
			return showSnoozed;
		},
		get unreadCount() {
			return unreadCount;
		},
		get groupBy() {
			return groupBy;
		},
		get hasSections() {
			return hasSections;
		},
		setGroupBy,
		get sort() {
			return viewSort;
		},
		setSort,
		get order() {
			return order;
		},
		get menu() {
			return me.data?.settings.menus.dash;
		},
		get categoryGroups() {
			return categoryGroups;
		},
		get projects() {
			return projects;
		},
		pinCategory,
		sel,
		byId,
		peek: peekThis,
		open,
		toggleMute,
		copyLinks: copyItemLinks,
		refresh,
		toggleShowSnoozed: () => (showSnoozed = !showSnoozed),
		snooze,
		unsnooze,
		setRead: setItemsRead,
		markAllRead
	};
	const menuFor = (ids: string[]) => dashMenu(actions, ids);
	$effect(() => palette.register(() => dashCommands(actions, targets())));
</script>

<svelte:window onkeydown={onKey} />

<main data-page class="mx-auto max-w-4xl px-1 pt-2 pb-24 sm:pt-3">
	<div class="mb-1 flex h-9 items-center justify-between gap-2 pr-1.5 pl-1">
		<ListStatus
			updatedAt={data?.fetchedAt ?? null}
			updating={refreshing || revalidatingAfterOpen}
			onrefresh={refresh}
		/>
		<div class="flex items-center gap-0.5 pointer-coarse:gap-2">
			{#if snoozedCount || showSnoozed}
				<Tip
					text={showSnoozed ? 'Back to the list' : 'Show snoozed and muted items'}
					keys={keysOf('dash.showSnoozed')[0]}
				>
					{#snippet children(props)}
						<ToolbarButton
							{...props}
							icon={AlarmClock}
							label="Hidden"
							count={snoozedCount || undefined}
							active={showSnoozed}
							aria-pressed={showSnoozed}
							aria-label="Hidden, {snoozedCount}"
							onclick={() => (showSnoozed = !showSnoozed)}
						/>
					{/snippet}
				</Tip>
			{/if}
			<DisplayMenu
				{groupBy}
				{groupByName}
				{groupByChoices}
				{setGroupBy}
				sort={viewSort}
				{setSort}
				{editSectionsPath}
				{hasSections}
				{noProjectAccess}
				{keepClosed}
				{setKeepClosed}
				{closedLabel}
			/>
			<KindSelect
				kinds={viewKinds(view)}
				shown={kinds}
				count={countIn}
				onchange={(next) => show(next.length > 1 ? 'both' : next[0])}
			/>
			<MarkFilter groups={categoryGroups} count={categoryCount} bind:value={categoryFilter} />
		</div>
	</div>

	{#each failedKinds as k (k)}
		{@const failed = queryOf(k)}
		<Notice tone="bad" title="Could not load {kindNoun(k)}" class="mx-3 mb-3">
			{failed.error?.message}
			{#snippet actions()}
				<Button
					size="xs"
					variant="outline"
					disabled={failed.isFetching}
					onclick={() => failed.refetch()}>{failed.isFetching ? 'Trying…' : 'Try again'}</Button
				>
			{/snippet}
		</Notice>
	{/each}
	{#each data?.errors ?? [] as err (err)}
		{@const help = tokenHelp(err)}
		<!-- A known token limit is advice, not a failure: the other results are all here. You can
		     hide advice for good (per note); a failed search always shows. -->
		{#if !help}
			<Notice tone="bad" title="A search failed" class="mx-3 mb-3">{err}</Notice>
		{:else if !dismissedNotes.keys.includes(help.title)}
			<Notice title={help.title} class="mx-3 mb-3">
				{help.body}
				{#snippet actions()}
					<Button size="xs" variant="outline" href="/settings/general#token"
						>GitHub access settings</Button
					>
					<Button size="xs" variant="ghost" onclick={() => dismissNote(help.title)}
						>Don't show again</Button
					>
				{/snippet}
			</Notice>
		{/if}
	{/each}
	{#each data?.skipped ?? [] as note (note)}
		<p class="mb-2 px-3 text-xs text-signal-warn">{note}</p>
	{/each}

	{#if pending}
		<RowsSkeleton table={tableLayout} />
	{:else if !filtered.length && !listKept}
		{#if categoryFilter.length && shownPopulation.length}
			<EmptyState icon={FunnelX} title="Nothing in these categories">
				<Button variant="outline" size="sm" class="mt-3" onclick={() => (categoryFilter = [])}
					>Show every category</Button
				>
			</EmptyState>
		{:else if everyKindAnswered && showSnoozed}
			<EmptyState icon={AlarmClock} title="Nothing is snoozed or muted" />
		{:else if everyKindAnswered}
			<EmptyState icon={Check} title="All quiet" drawn>
				No open {noun} in {view.name}.
				<a class="text-link" href="/settings/views#view-{view.id}">Edit its searches</a>
			</EmptyState>
		{/if}
	{:else}
		<ContextMenu.Root bind:open={contextOpen}>
			<ContextMenu.Trigger>
				{#snippet child({ props })}
					<div {...props} oncontextmenucapture={onContextMenu}>
						{#key listShape}
							<div in:fade={LIST_SWAP} bind:this={groupsEl}>
								{#each listed as section (section.key)}
									{@const closed = isCollapsed(section.key)}
									<section
										animate:flipGroup={FLIP}
										out:fold
										onoutrostart={outroStarted}
										onoutroend={outroEnded}
										class="pb-4"
									>
										{#if section.label}
											<SectionHeader
												label={section.label}
												count={section.units.length}
												dot={section.color ? statusColor(section.color) : undefined}
												{closed}
												ontoggle={() => {
													groupMotion = true;
													setCollapsed(section.key, !closed);
												}}
											/>
										{/if}
										{#if !closed}
											<!-- Opening or closing a section slides it; the rows' own transitions are local,
									     so they do not also play. -->
											<ul
												transition:fold={{ duration: groupMotion ? BASE_MS : 0 }}
												class="relative grid grid-cols-1"
												role="listbox"
												aria-multiselectable="true"
												aria-label={section.label || view.name}
											>
												{#each section.units as unit (unit.key)}
													<li
														animate:flipInGroup={FLIP}
														in:rise={{ y: -8 }}
														out:fold
														onoutrostart={outroStarted}
														onoutroend={outroEnded}
														class="min-w-0 pb-0.5"
													>
														{#if unit.stack}
															{@render stackRow(unit.stack)}
														{:else}
															{@render itemRow(unit.item)}
														{/if}
													</li>
												{/each}
											</ul>
										{/if}
									</section>
								{/each}
							</div>
						{/key}
					</div>
				{/snippet}
			</ContextMenu.Trigger>
			<ContextMenu.Content class="w-64">
				<AppMenu entries={menuFor(menuIds)} kind="context" />
			</ContextMenu.Content>
		</ContextMenu.Root>
	{/if}
</main>

<LayoutOffer />

<BulkBar count={sel.size} onclear={() => sel.clear()}>
	<SnoozeButton
		snoozed={showSnoozed}
		items={targets().flatMap((id) => byId(id) ?? [])}
		labelClass="max-sm:sr-only"
		onpick={(choice) => snooze(targets(), choice)}
		onwake={() => unsnooze(targets())}
	/>
	<IconButton
		icon={MailOpen}
		label="Mark as read or unread"
		keys={keysOf('dash.read')[0]}
		onclick={() => toggleItemsRead(targets())}
	/>
	<IconButton
		icon={Link}
		label="Copy links"
		keys={keysOf('list.copy')[0]}
		onclick={() => copyItemLinks(targets())}
	/>
</BulkBar>

{#snippet itemRow(i: DashItem, stack?: Stack)}
	<SwipeRow left={swipeSide('left', i)} right={swipeSide('right', i)}>
		{@const rowProps = {
			item: i,
			marks: marksFor(i),
			selected: i.id === selectedId && !peekedOutsideMember,
			checked: sel.has(i.id),
			selecting: sel.size > 0,
			onopen: open,
			onsnooze: (x: DashItem) => toggleSnooze([x.id]),
			onmute: (x: DashItem) => toggleMute([x.id]),
			oncopy: (x: DashItem) => copyItemLinks([x.id]),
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
	<SnoozeButton
		snoozed={!!i.dismissed}
		items={[i]}
		labelClass="max-sm:sr-only"
		onpick={(choice) => snooze([i.id], choice)}
		onwake={() => unsnooze([i.id])}
	/>
	<IconButton
		icon={Link}
		label="Copy link"
		keys={keysOf('list.copy')[0]}
		onclick={() => copyItemLinks([i.id])}
	/>
{/snippet}

<ShortcutsDialog
	bind:open={helpOpen}
	shortcuts={shortcutsFor(['global', ...VIEW_KEY_SCOPES, 'peek'], LIST_MOUSE)}
/>

<Peek />
