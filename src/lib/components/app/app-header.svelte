<script lang="ts">
	import { keysOf } from '$lib/keys.svelte';
	import { goto, preloadCode } from '$app/navigation';
	import { SETTINGS_SECTIONS } from '$lib/shared/settings-schema';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { alertsQuery, itemsQuery, meQuery, signOut } from '$lib/queries';
	import { fitItems } from '$lib/fit';
	import { tick } from 'svelte';
	import { alertsSeen } from '$lib/alerts.svelte';
	import { countsAsUnread, newAlertCount } from '$lib/tab-status';
	import { ui } from '$lib/ui.svelte';
	import { cn } from '$lib/utils';
	import * as Avatar from '$lib/components/ui/avatar';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import { SlidingPill } from '$lib/components/ui/sliding-pill';
	import Settings from '@lucide/svelte/icons/settings';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import { MediaQuery } from 'svelte/reactivity';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import { SITE_URL } from '$lib/site';
	import Search from '@lucide/svelte/icons/search';
	import Bell from '@lucide/svelte/icons/bell';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Plus from '@lucide/svelte/icons/plus';
	import { palette } from '$lib/palette.svelte';
	import Keys from './keys.svelte';
	import Tip from './tip.svelte';

	const me = createQuery(meQuery);
	const touchOnly = new MediaQuery('pointer: coarse');

	const preloadAccountMenuPages = () =>
		Promise.all([
			preloadCode(SETTINGS_SECTIONS.general.href),
			preloadCode(SETTINGS_SECTIONS.keys.href)
		]).catch(() => {});
	const items = createQuery(itemsQuery);
	const unreadIn = (viewId: string) =>
		(items.data?.rows ?? []).filter((i) => countsAsUnread(i) && i.views.includes(viewId)).length;

	// Alerts newer than the last time you opened the history (on this device).
	const alerts = createQuery(alertsQuery);
	const newAlerts = $derived(newAlertCount(alerts.data, alertsSeen.at));

	const links = $derived([
		...(me.data?.settings.views ?? []).map((v) => ({
			href: `/v/${v.id}`,
			label: v.name,
			badge: unreadIn(v.id)
		}))
	]);

	const GAP = 2;
	const NEW_WIDTH = 28;
	let navWidth = $state(0);
	let measure = $state<HTMLElement | null>(null);
	let widths = $state<number[]>([]);
	let moreWidth = $state(0);
	$effect(() => {
		void links.map((l) => l.label).join();
		void navWidth;
		tick().then(() => {
			if (!measure) return;
			widths = [...measure.querySelectorAll<HTMLElement>('[data-link]')].map((e) => e.offsetWidth);
			moreWidth = measure.querySelector<HTMLElement>('[data-more]')?.offsetWidth ?? 0;
		});
	});
	const measured = $derived(navWidth > 0 && widths.length === links.length);
	const shown = $derived(
		!measured
			? links.map((_, k) => k)
			: fitItems(widths, navWidth, {
					gap: GAP,
					moreWidth,
					reserved: NEW_WIDTH,
					keep: links.findIndex((l) => active(l.href))
				})
	);
	const overflow = $derived(links.filter((_, k) => !shown.includes(k)));
	const active = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	const MAX_BADGE = 99;
	const badgeText = (n: number) => (n > MAX_BADGE ? `${MAX_BADGE}+` : String(n));
	const linkName = (l: { label: string; badge: number }) =>
		l.badge ? `${l.label}, ${l.badge} unread` : l.label;
	const TAB_CLASS =
		'pressable touch-target relative flex h-7 shrink-0 items-center rounded-lg px-2.5 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';
	const MORE_CLASS = `${TAB_CLASS} gap-1`;
	const ICON_BUTTON_CLASS =
		'pressable touch-target relative flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

	let pointerLast = $state(false);

	let ringing = $state(false);
	let alertsBefore: number | undefined;
	$effect(() => {
		if (!alerts.data) return;
		if (alertsBefore !== undefined && newAlerts > alertsBefore) ringing = true;
		alertsBefore = newAlerts;
	});
</script>

{#snippet badge(n: number, extra = '')}
	{#if n}
		<span
			aria-hidden="true"
			class={cn(
				'min-w-4 rounded-full bg-signal-review/12 px-1 text-center text-2xs leading-4 font-medium text-signal-review tabular-nums dark:bg-signal-review/20',
				extra
			)}>{badgeText(n)}</span
		>
	{/if}
{/snippet}

{#snippet moreLabel(waiting: boolean)}
	<span class="hidden sm:inline">More</span>
	{#if waiting}<span class="size-1.5 rounded-full bg-signal-review"></span>{/if}
	<ChevronDown class="size-3.5" />
{/snippet}

{#snippet link(l: { href: string; label: string; badge: number }, measured: boolean)}
	<a
		href={l.href}
		data-link={measured ? '' : undefined}
		tabindex={measured ? -1 : undefined}
		aria-label={linkName(l)}
		aria-current={!measured && active(l.href) ? 'page' : undefined}
		class={cn(TAB_CLASS, 'max-w-48 gap-1.5', active(l.href) && 'text-foreground')}
	>
		<span class="truncate">{l.label}</span>
		{@render badge(l.badge, 'shrink-0')}
	</a>
{/snippet}

<svelte:window
	onkeydowncapture={() => (pointerLast = false)}
	onpointerdowncapture={() => (pointerLast = true)}
/>

<header class="sticky top-0 z-20 border-b border-hairline bg-background/80 backdrop-blur-xl">
	<div data-header-bar class="mx-auto flex h-12 max-w-4xl items-center gap-3 px-3 sm:gap-4 sm:px-4">
		<a
			href={SITE_URL}
			aria-label="Hush for GitHub home page"
			class="touch-target relative flex shrink-0 pressable items-center gap-2 rounded-md font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
		>
			<img src="/icon.svg" alt="" class="size-5 rounded-[5px]" />
			<span class="hidden sm:inline">hush</span>
		</a>
		<div class="relative min-w-0 flex-1" bind:clientWidth={navWidth}>
			<div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
				<div bind:this={measure} class="invisible absolute top-0 left-0 flex w-max gap-0.5 text-sm">
					{#each links as l (l.href)}{@render link(l, true)}{/each}
					<span data-more class={MORE_CLASS}>{@render moreLabel(true)}</span>
				</div>
			</div>
			<nav
				class={cn(
					'relative isolate flex min-w-0 items-center gap-0.5 text-sm',
					!measured && 'overflow-hidden'
				)}
				aria-label="Views"
			>
				<SlidingPill
					target="[aria-current='page']"
					follow={page.url.pathname}
					instant={!pointerLast}
					class="-z-10 rounded-lg bg-muted"
				/>
				{#each links as l, k (l.href)}
					{#if shown.includes(k)}{@render link(l, false)}{/if}
				{/each}
				{#if overflow.length}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger class={MORE_CLASS} aria-label="More views">
							{@render moreLabel(overflow.some((l) => l.badge))}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="start" class="min-w-48">
							{#each overflow as l (l.href)}
								<DropdownMenu.Item
									onclick={() => goto(l.href)}
									class="gap-2"
									aria-label={linkName(l)}
								>
									{l.label}{@render badge(l.badge, 'ml-auto')}
								</DropdownMenu.Item>
							{/each}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				{/if}
				<Tip text="New view">
					{#snippet children(props)}
						<a
							{...props}
							href="/settings/views?new=1"
							class={ICON_BUTTON_CLASS}
							aria-label="New view"><Plus class="size-4" /></a
						>
					{/snippet}
				</Tip>
			</nav>
		</div>
		<div class="ml-auto flex items-center gap-1 pointer-coarse:gap-2.5">
			<Tip text="Search and commands" keys={keysOf('palette')[0]}>
				{#snippet children(props)}
					<button
						{...props}
						type="button"
						aria-label="Search and commands ({keysOf('palette')[0] ?? ''})"
						class="touch-target relative flex h-7 pressable items-center gap-2 rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-md:w-7 max-md:justify-center md:mr-1 md:bg-muted/70 md:pr-1.5 md:pl-2 md:text-xs"
						onclick={() => (palette.open = true)}
					>
						<Search class="size-4 md:size-3.5" /><span class="hidden md:inline">Search</span>
						<Keys text={keysOf('palette')[0]} class="hidden md:inline-flex" />
					</button>
				{/snippet}
			</Tip>
			<Tip text="Alerts">
				{#snippet children(props)}
					<button
						{...props}
						type="button"
						aria-label={newAlerts ? `Alerts, ${newAlerts} new` : 'Alerts'}
						aria-pressed={ui.alertsOpen}
						class={cn(ICON_BUTTON_CLASS, ui.alertsOpen && 'bg-muted text-foreground')}
						onclick={() => (ui.alertsOpen = !ui.alertsOpen)}
					>
						<Bell
							class={cn('size-4 origin-top', ringing && 'animate-bell')}
							onanimationend={() => (ringing = false)}
						/>
						{#if newAlerts}
							<span
								class="absolute top-0 right-0 min-w-3.5 rounded-full bg-signal-review px-0.5 text-center text-[0.5625rem] leading-3.5 font-semibold text-white tabular-nums ring-2 ring-background"
								>{newAlerts > 9 ? '9+' : newAlerts}</span
							>
						{/if}
					</button>
				{/snippet}
			</Tip>
			{#if me.data}
				<DropdownMenu.Root onOpenChange={(open) => open && preloadAccountMenuPages()}>
					<DropdownMenu.Trigger
						aria-label="Account menu"
						class="touch-target relative pressable cursor-pointer rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:ml-1"
					>
						<Avatar.Root class="size-7">
							<Avatar.Image src={me.data.avatarUrl} alt={me.data.login} />
							<Avatar.Fallback>{me.data.login.slice(0, 2).toUpperCase()}</Avatar.Fallback>
						</Avatar.Root>
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="min-w-56">
						<DropdownMenu.Label>
							<div class="text-sm font-medium text-foreground">{me.data.name ?? me.data.login}</div>
							<div class="text-xs font-normal text-muted-foreground">@{me.data.login}</div>
						</DropdownMenu.Label>
						{#if me.data.tokenSource === 'own'}
							<DropdownMenu.Item>
								{#snippet child({ props })}
									<a {...props} href="{SETTINGS_SECTIONS.general.href}#token"
										><KeyRound class="text-signal-warn" /> Using a custom token</a
									>
								{/snippet}
							</DropdownMenu.Item>
						{/if}
						<DropdownMenu.Separator />
						<DropdownMenu.Item>
							{#snippet child({ props })}
								<a {...props} href={SETTINGS_SECTIONS.general.href}><Settings /> Settings</a>
							{/snippet}
						</DropdownMenu.Item>
						{#if !touchOnly.current}
							<DropdownMenu.Item>
								{#snippet child({ props })}
									<a {...props} href={SETTINGS_SECTIONS.keys.href}
										><Keyboard /> Keyboard shortcuts<DropdownMenu.Shortcut
											>{keysOf('list.help')[0] ?? ''}</DropdownMenu.Shortcut
										></a
									>
								{/snippet}
							</DropdownMenu.Item>
						{/if}
						<DropdownMenu.Item>
							{#snippet child({ props })}
								<a {...props} href="{SITE_URL}/docs" target="_blank" rel="noreferrer"
									><BookOpen /> Docs</a
								>
							{/snippet}
						</DropdownMenu.Item>
						<DropdownMenu.Item onclick={signOut}><LogOut /> Sign out</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		</div>
	</div>
</header>
