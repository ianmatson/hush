<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fly } from 'svelte/transition';
	import { toast } from 'svelte-sonner';
	import { commandFor, ignoreKey, keyActivatesFocusedControl } from '$lib/keys.svelte';
	import { SLOW_MS, easeOut, rise, unlessCalm } from '$lib/motion';
	import { GH_ACTIONS } from '$lib/shared/actions';
	import { closedSectionLabel, keepsClosed } from '$lib/shared/closed-items';
	import { groupByLabel, groupByOptions } from '$lib/shared/grouping';
	import { UNTIL_NEW_ACTIVITY } from '$lib/shared/item-snooze';
	import { VIEW_SCOPES, type KeyScope } from '$lib/shared/keymap';
	import { sortOfView } from '$lib/shared/sorting';
	import { DEFAULT_SWIPE } from '$lib/shared/swipe';
	import type { DashItem, DashKind, GroupBy } from '$lib/shared/types';
	import { untilTomorrow } from '$lib/snooze-menu';
	import { swipeSide } from '$lib/swipe-sides';
	import { undo } from '$lib/undo.svelte';
	import { cn } from '$lib/utils';
	import { wideScreen } from '$lib/viewport';
	import { Segmented } from '$lib/components/ui/segmented';
	import { Sheet } from '$lib/components/ui/sheet';
	import AlertsButton from '$lib/components/app/alerts-button.svelte';
	import BulkBar from '$lib/components/app/bulk-bar.svelte';
	import DashRow from '$lib/components/app/dash-row.svelte';
	import DisplayMenu from '$lib/components/app/display-menu.svelte';
	import EmptyState from '$lib/components/app/empty-state.svelte';
	import Face from '$lib/components/app/face.svelte';
	import GroupedList from '$lib/components/app/grouped-list.svelte';
	import HiddenButton from '$lib/components/app/hidden-button.svelte';
	import IconButton from '$lib/components/app/icon-button.svelte';
	import Keys from '$lib/components/app/keys.svelte';
	import KindSelect from '$lib/components/app/kind-select.svelte';
	import ListStatus from '$lib/components/app/list-status.svelte';
	import SearchButton from '$lib/components/app/search-button.svelte';
	import SwipeRow from '$lib/components/app/swipe-row.svelte';
	import Toasts from '$lib/components/app/toasts.svelte';
	import ViewTabs from '$lib/components/app/view-tabs.svelte';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import Check from '@lucide/svelte/icons/check';
	import Plus from '@lucide/svelte/icons/plus';
	import {
		ALERT_NUMBER,
		DEMO_CATEGORY_GROUPS,
		DEMO_ME,
		DEMO_PROJECT,
		DEMO_REPO,
		DEMO_VIEWS,
		demoSubject
	} from './demo-data';
	import { demoKey } from './demo-keys';
	import DemoPeek from './demo-peek.svelte';
	import { idOf } from './demo-subject';
	import { Demo } from './demo.svelte';
	import PushAlert from './push-alert.svelte';

	const KINDS: DashKind[] = ['pr', 'issue'];
	const SCOPES: KeyScope[] = ['global', 'peek', ...VIEW_SCOPES];
	const GROUPINGS = groupByOptions(DEMO_CATEGORY_GROUPS, [DEMO_PROJECT], true);
	const groupingName = (by: GroupBy) => groupByLabel(by, DEMO_CATEGORY_GROUPS, [DEMO_PROJECT]);
	const TOUR = (['role', 'status', 'custom'] satisfies GroupBy[]).map((value) => ({
		value,
		label: groupingName(value)
	}));
	const TOUR_STEP_MS = 3400;
	const TOUR_GLIDE_MS = 560;
	const MOSTLY_IN_VIEW = 0.4;
	const ALERT = demoSubject(ALERT_NUMBER);

	const demo = new Demo();
	$effect(() => () => demo.stop());

	let stage = $state<HTMLElement | null>(null);
	let inUse = $state(false);
	let toured = $state(false);
	let alerting = $state(true);

	const population = $derived(demo.population());
	const tabs = $derived(
		DEMO_VIEWS.map((view) => ({
			id: view.id,
			label: view.name,
			badge: demo.population(view, false).filter((i) => i.unread).length
		}))
	);
	const listId = $derived(JSON.stringify([demo.viewId, demo.kinds, demo.showHidden]));
	const peekedId = $derived(demo.peeking ? demo.current?.id : undefined);
	$effect(() => {
		const id = peekedId;
		if (id) untrack(() => demo.setRead([id], true));
	});

	function noteUse(e: Event) {
		inUse = !!stage && e.target instanceof Node && stage.contains(e.target);
		if (inUse) toured = true;
	}

	function playTour(node: HTMLElement) {
		if (toured || prefersReducedMotion.current) return;
		let steps: ReturnType<typeof setInterval> | undefined;
		const seen = new IntersectionObserver(
			([{ intersectionRatio }]) => {
				clearInterval(steps);
				if (intersectionRatio >= MOSTLY_IN_VIEW)
					steps = setInterval(showNextGrouping, TOUR_STEP_MS);
			},
			{ threshold: MOSTLY_IN_VIEW }
		);
		seen.observe(node);
		return () => {
			clearInterval(steps);
			seen.disconnect();
		};
	}

	function showNextGrouping() {
		const now = TOUR.findIndex(({ value }) => value === demo.view.groupBy);
		demo.changeView({ groupBy: TOUR[(now + 1) % TOUR.length].value });
	}

	const openOnGitHub = (i: DashItem) => window.open(i.url, '_blank', 'noopener');

	async function move(step: number) {
		demo.move(step);
		await tick();
		stage?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
	}

	function openAlert() {
		alerting = false;
		demo.open('mine');
		demo.kinds = KINDS;
		demo.showHidden = false;
		demo.show(idOf(ALERT));
	}

	function onRowClick(e: MouseEvent, { id }: DashItem) {
		const order = demo.order.map((i) => i.id);
		if (!demo.selection.click(e, id, order, demo.current?.id)) demo.show(id);
	}

	const COMMANDS: Record<string, () => unknown> = {
		undo: undo.last,
		'list.next': () => move(1),
		'list.prev': () => move(-1),
		'list.peek': () => (demo.peeking = !demo.peeking),
		'list.select': () => demo.current && demo.selection.toggle(demo.current.id),
		'list.escape': () => (demo.peeking ? (demo.peeking = false) : demo.selection.clear()),
		'list.openGitHub': () => demo.current && openOnGitHub(demo.current),
		'list.copy': () => demo.copyLinks(demo.targets),
		'list.refresh': () => demo.refresh(),
		'dash.snooze': () =>
			demo.showHidden ? demo.unsnooze(demo.targets) : demo.snooze(demo.targets, UNTIL_NEW_ACTIVITY),
		'dash.snoozeTomorrow': () => demo.snooze(demo.targets, untilTomorrow().choice),
		'dash.mute': () => demo.toggleMute(demo.targets),
		'dash.read': () => demo.toggleRead(demo.targets),
		'dash.showSnoozed': () => (demo.showHidden = !demo.showHidden),
		...Object.fromEntries(
			DEMO_VIEWS.map(({ id }, n) => [`dash.view.${n + 1}`, () => demo.open(id)])
		)
	};

	function onKey(e: KeyboardEvent) {
		if (!inUse || ignoreKey(e) || keyActivatesFocusedControl(e)) return;
		const command = commandFor(e, SCOPES);
		if (!command) return;
		const action = demo.offered.find(({ id }) => GH_ACTIONS[id].command === command);
		const run = action ? () => demo.run(action.id) : COMMANDS[command];
		if (!run) return;
		e.preventDefault();
		run();
	}
</script>

<svelte:window onpointerdowncapture={noteUse} onfocusincapture={noteUse} onkeydown={onKey} />

<div
	bind:this={stage}
	{@attach playTour}
	class="grid grid-cols-1 gap-4 text-left text-sm [--demo-peek-w:27rem]"
	role="region"
	aria-label="Interactive demo of Hush"
>
	<div class="flex items-center justify-center gap-2.5">
		<span class="text-ui text-muted-foreground max-sm:hidden">Group by</span>
		<Segmented
			label="Group by"
			options={TOUR}
			value={demo.view.groupBy}
			onchange={(groupBy) => demo.changeView({ groupBy })}
		/>
	</div>

	<div class="relative">
		<div
			class="relative h-[min(44rem,100svh-6rem)] overflow-hidden rounded-2xl bg-surface shadow-modal"
		>
			<div
				class={cn(
					'relative flex h-full min-w-0 flex-col contain-layout',
					peekedId && 'lg:mr-(--demo-peek-w)'
				)}
			>
				{@render header()}
				<div class="min-h-0 flex-1 overflow-y-auto [--header-h:0px]">
					<div class="mx-auto max-w-4xl px-1 pt-2 pb-20 sm:pt-3">
						{@render toolbar()}
						<GroupedList
							groups={demo.groups}
							groupBy={demo.view.groupBy}
							population={listId}
							label={demo.view.name}
							glideMs={toured ? SLOW_MS : TOUR_GLIDE_MS}
							isClosed={(key) => demo.folded.has(key)}
							ontoggle={(key) => demo.fold(key)}
							{row}
							{empty}
						/>
					</div>
				</div>
				<BulkBar
					items={demo.order.filter((i) => demo.selection.has(i.id))}
					actions={demo}
					onclear={() => demo.selection.clear()}
				/>
				{#if wideScreen.current}<Toasts />{/if}
			</div>
			{#if peekedId && wideScreen.current}
				<aside
					aria-label="Peek"
					class="absolute inset-y-0 right-0 flex w-(--demo-peek-w) flex-col border-l border-hairline bg-surface shadow-panel [--surface:var(--panel)] max-lg:hidden"
					transition:fly={{
						x: '100%',
						opacity: 1,
						duration: unlessCalm(SLOW_MS),
						easing: easeOut
					}}
				>
					<DemoPeek {demo} />
				</aside>
			{/if}
		</div>
		{#if alerting}
			<div
				class="z-10 w-76 animate-[arrive_480ms_var(--ease-out)_backwards] [--arrive-from:-0.75rem] motion-reduce:[--arrive-from:0px] max-lg:mx-auto max-lg:mt-4 max-lg:max-w-full lg:absolute lg:-top-21 lg:-right-3 min-[92rem]:-right-8"
				out:rise={{ y: -8 }}
			>
				<PushAlert title="Review requested" body={[ALERT.title, DEMO_REPO]} onopen={openAlert} />
			</div>
		{/if}
	</div>

	<p class="text-center text-ui text-pretty text-muted-foreground">
		A working demo with real pull requests and issues from <a
			class="text-link"
			href="https://github.com/PostHog/posthog.com"
			rel="noreferrer">PostHog/posthog.com</a
		>.
		<span class="pointer-coarse:hidden"
			>Click a row, or use <Keys text={demoKey('list.next')} />
			<Keys text={demoKey('list.prev')} /> to move and <Keys text={demoKey('dash.snooze')} /> to snooze.</span
		><span class="pointer-fine:hidden">Tap a row to peek, or swipe it right to snooze.</span>
	</p>
</div>
{#if !wideScreen.current}
	<Sheet
		open={!!peekedId}
		title={demo.current?.title ?? 'Peek'}
		class="h-[88dvh]"
		onclose={() => (demo.peeking = false)}
	>
		<DemoPeek {demo} />
	</Sheet>
	<Toasts />
{/if}

{#snippet header()}
	<div
		class="flex h-12 shrink-0 items-center gap-3 border-b border-hairline px-4 max-sm:px-3 sm:gap-4"
	>
		<span class="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
			<img src="/icon.svg" alt="" class="size-5 rounded-[5px]" />
			<span class="hidden sm:inline">hush</span>
		</span>
		<ViewTabs {tabs} current={demo.viewId} onpick={(id) => demo.open(id)}>
			<IconButton
				icon={Plus}
				label="New view"
				onclick={() =>
					toast('A new view is a name and a search', {
						description: 'For example: repo:acme/web is:open size:<50'
					})}
			/>
		</ViewTabs>
		<div class="ml-auto flex items-center gap-controls">
			<SearchButton
				onclick={() =>
					toast('Search finds pull requests, issues, pages, and commands', {
						description: `In Hush, ${demoKey('palette')} opens it from anywhere.`
					})}
			/>
			<AlertsButton count={alerting ? 1 : 0} open={false} onclick={() => (alerting = !alerting)} />
			<Face src={DEMO_ME.avatar} name={DEMO_ME.login} class="size-7 md:ml-1" />
		</div>
	</div>
{/snippet}

{#snippet toolbar()}
	<div class="mb-1 flex h-9 items-center justify-between gap-2 pr-1.5 pl-1">
		<ListStatus
			updatedAt={demo.updatedAt}
			updating={demo.updating}
			onrefresh={() => demo.refresh()}
		/>
		<div class="flex items-center gap-controls">
			<HiddenButton
				count={demo.population(demo.view, true).length}
				active={demo.showHidden}
				onclick={() => (demo.showHidden = !demo.showHidden)}
			/>
			<DisplayMenu
				groupBy={demo.view.groupBy}
				groupByName={groupingName(demo.view.groupBy)}
				groupByChoices={GROUPINGS}
				setGroupBy={(groupBy) => demo.changeView({ groupBy })}
				sort={sortOfView(demo.view)}
				setSort={(sort) => demo.changeView({ sort })}
				editPath="/docs/views"
				noProjectAccess={false}
				keepClosed={keepsClosed(demo.view)}
				setKeepClosed={(keepClosed) => demo.changeView({ keepClosed })}
				closedLabel={closedSectionLabel(demo.kinds)}
			/>
			<KindSelect
				kinds={KINDS}
				shown={demo.kinds}
				count={(kind) => population.filter((i) => i.kind === kind).length}
				onchange={(kinds) => (demo.kinds = kinds)}
			/>
		</div>
	</div>
{/snippet}

{#snippet row({ item }: { item: DashItem })}
	<SwipeRow
		left={swipeSide(DEFAULT_SWIPE.dash.left, item, demo)}
		right={swipeSide(DEFAULT_SWIPE.dash.right, item, demo)}
	>
		<DashRow
			{item}
			selected={item.id === demo.current?.id}
			checked={demo.selection.has(item.id)}
			selecting={demo.selection.size > 0}
			actions={demo}
			onopen={openOnGitHub}
			onrowclick={(e) => onRowClick(e, item)}
			ontoggle={() => demo.selection.toggle(item.id)}
		/>
	</SwipeRow>
{/snippet}

{#snippet empty()}
	{#if demo.showHidden}
		<EmptyState icon={AlarmClock} title="Nothing is snoozed or muted" />
	{:else}
		<EmptyState icon={Check} title="All quiet" drawn>
			What you put aside comes back when there is news.
		</EmptyState>
	{/if}
{/snippet}
