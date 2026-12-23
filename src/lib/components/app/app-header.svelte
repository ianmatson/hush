<script lang="ts">
	import { keysOf } from '$lib/keys.svelte';
	import { goto, preloadCode } from '$app/navigation';
	import { SETTINGS_PAGES } from '$lib/shared/settings-schema';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { alertsQuery, itemsQuery, meQuery, signOut } from '$lib/queries';
	import { SEARCH_PATH } from '$lib/search-page';
	import { SEARCH_VIEW_ID } from '$lib/shared/item-views';
	import { alertsSeen } from '$lib/alerts.svelte';
	import { countsAsUnread, newAlertCount } from '$lib/tab-status';
	import { ui } from '$lib/ui.svelte';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import Settings from '@lucide/svelte/icons/settings';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Keyboard from '@lucide/svelte/icons/keyboard';
	import { roomForSidebar, touchScreen } from '$lib/viewport';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import { SITE_URL } from '$lib/site';
	import Plus from '@lucide/svelte/icons/plus';
	import { palette } from '$lib/palette.svelte';
	import AlertsButton from './alerts-button.svelte';
	import Face from './face.svelte';
	import IconButton from './icon-button.svelte';
	import SearchButton from './search-button.svelte';
	import ViewTabs from './view-tabs.svelte';

	const viewPath = (id: string) => `/v/${id}`;

	const me = createQuery(meQuery);

	const firstSettingsPage = $derived(
		roomForSidebar.current ? SETTINGS_PAGES.appearance.href : '/settings'
	);
	const items = createQuery(itemsQuery);
	const unreadIn = (viewId: string) =>
		(items.data?.rows ?? []).filter((i) => countsAsUnread(i) && i.views.includes(viewId)).length;

	// Alerts newer than the last time you opened the history (on this device).
	const alerts = createQuery(alertsQuery);

	const tabs = $derived(
		(me.data?.settings.views ?? []).map((v) => ({
			id: v.id,
			label: v.name,
			badge: unreadIn(v.id),
			href: viewPath(v.id)
		}))
	);
	const searching = $derived(page.url.pathname === SEARCH_PATH);
	const current = $derived(
		searching ? SEARCH_VIEW_ID : tabs.find(({ href }) => page.url.pathname === href)?.id
	);
</script>

<header class="sticky top-0 z-20 border-b border-hairline bg-background/80 backdrop-blur-xl">
	<div
		data-header-bar
		class="mx-auto flex h-12 max-w-(--page-max-w) items-center gap-3 px-4 sm:gap-4"
	>
		<a
			href={SITE_URL}
			aria-label="Hush for GitHub home page"
			class="touch-target relative flex shrink-0 pressable items-center gap-2 rounded-md font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
		>
			<img src="/icon.svg" alt="" class="size-5 rounded-[5px]" />
			<span class="hidden sm:inline">hush</span>
		</a>
		<ViewTabs {tabs} {current} onpick={(id) => goto(viewPath(id))}>
			<IconButton
				icon={Plus}
				label="New view"
				href={SEARCH_PATH}
				aria-current={searching ? 'page' : undefined}
			/>
		</ViewTabs>
		<div class="ml-auto flex items-center gap-controls">
			<SearchButton onclick={() => (palette.open = true)} />
			<AlertsButton
				count={alerts.data && newAlertCount(alerts.data, alertsSeen.at)}
				open={ui.alertsOpen}
				onclick={() => (ui.alertsOpen = !ui.alertsOpen)}
			/>
			{#if me.data}
				<DropdownMenu.Root
					onOpenChange={(open) => open && preloadCode(firstSettingsPage).catch(() => {})}
				>
					<DropdownMenu.Trigger
						aria-label="Account menu"
						class="touch-target relative pressable cursor-pointer rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:ml-1"
					>
						<Face src={me.data.avatarUrl} name={me.data.login} class="size-7" />
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="min-w-56">
						<DropdownMenu.Label>
							<div class="text-sm font-medium text-foreground">{me.data.name ?? me.data.login}</div>
							<div class="text-xs font-normal text-muted-foreground">@{me.data.login}</div>
						</DropdownMenu.Label>
						{#if me.data.tokenSource === 'own'}
							<DropdownMenu.Item>
								{#snippet child({ props })}
									<a {...props} href="{SETTINGS_PAGES.account.href}#token"
										><KeyRound class="text-signal-warn" /> Using a custom token</a
									>
								{/snippet}
							</DropdownMenu.Item>
						{/if}
						<DropdownMenu.Separator />
						<DropdownMenu.Item>
							{#snippet child({ props })}
								<a {...props} href={firstSettingsPage}><Settings /> Settings</a>
							{/snippet}
						</DropdownMenu.Item>
						{#if !touchScreen.current}
							<DropdownMenu.Item onclick={() => (ui.shortcutsOpen = true)}>
								<Keyboard /> Keyboard shortcuts<DropdownMenu.Shortcut
									>{keysOf('help')[0]}</DropdownMenu.Shortcut
								>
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
