<script lang="ts">
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { takeSearchParams } from '$lib/search-params';
	import { page } from '$app/state';
	import { createQuery, useIsRestoring } from '@tanstack/svelte-query';
	import { ApiError } from '$lib/api';
	import { keys, leaveTo, meQuery, queryClient } from '$lib/queries';
	import AppHeader from './app-header.svelte';
	import TabStatus from './tab-status.svelte';
	import CommandPalette from './command-palette.svelte';
	import ItemHoverCard from './item-hover-card.svelte';
	import AlertsPanel from './alerts-panel.svelte';
	import ShortcutsDialog from './shortcuts-dialog.svelte';
	import { watchReturns } from '$lib/recheck';
	import { connectLive } from '$lib/live.svelte';
	import { clearNotificationsFor, clearNotificationsWhileAppIsOpen } from '$lib/notification-clear';
	import { subjectKey } from '$lib/shared/subject';
	import { openOrgNote } from '$lib/org-note.svelte';
	import { commandFor, ignoreKey, setKeyChanges } from '$lib/keys.svelte';
	import { palette } from '$lib/palette.svelte';
	import { ui } from '$lib/ui.svelte';
	import { undo } from '$lib/undo.svelte';
	import OrgNote from './org-note.svelte';
	import NavigationProgress from './navigation-progress.svelte';
	import Notice from './notice.svelte';
	import { peek } from '$lib/peek.svelte';
	import { Button } from '$lib/components/ui/button';

	let { children }: { children: Snippet } = $props();

	$effect(() => watchReturns());

	// Your keyboard shortcuts (the `keys` setting) over the defaults: every handler reads them.
	$effect(() => setKeyChanges(me.data?.settings.keys ?? {}));

	// Just signed in (?signed_in=1 from the callback): once the profile is here, show which orgs
	// the sign-in can see (only when Hush uses it, not a custom token).
	let justSignedIn = $state(false);
	onMount(() => {
		if (takeSearchParams('signed_in').signed_in !== '1') return;
		justSignedIn = true;
		// A new sign-in can mean a new token: what this browser cached may be out of date.
		for (const queryKey of [keys.items, keys.teams]) queryClient.invalidateQueries({ queryKey });
	});
	$effect(() => {
		if (!justSignedIn || !me.data) return;
		justSignedIn = false;
		if (me.data.tokenSource === 'app') openOrgNote().catch(() => {});
	});

	const isRestoring = useIsRestoring();
	const me = createQuery(meQuery);
	// Signed in: open the live socket (the server says what changed). Once per page: the profile
	// can flicker while the saved cache loads, and sign-out reloads the page anyway.
	let stopLive: (() => void) | undefined;
	$effect(() => {
		if (me.data && !stopLive) stopLive = connectLive();
	});
	onDestroy(() => stopLive?.());

	const clearMode = $derived(me.data?.settings.clearNotifications);
	$effect(() => {
		if (clearMode === 'open') return clearNotificationsWhileAppIsOpen();
	});
	$effect(() => {
		const target = peek.target;
		if (clearMode !== 'item' || !target) return;
		clearNotificationsFor(subjectKey(target.repo, target.number));
	});

	// Check the session once per page load, even when the cached profile is fresh.
	// Cached data shows at once; a 401 sends you to sign-in (see the QueryCache handler).
	let checked = false;
	$effect(() => {
		if (!isRestoring.current && !checked) {
			checked = true;
			queryClient.invalidateQueries({ queryKey: keys.me });
		}
	});
	const signedOut = $derived(me.error instanceof ApiError && me.error.status === 401);
	const onLogin = $derived(page.url.pathname === '/login');
	const signedIn = $derived(!!me.data && !signedOut && !onLogin);

	$effect(() => {
		if (signedOut && !onLogin) leaveTo('/login');
		else if (me.isSuccess && onLogin) goto('/v', { replaceState: true });
	});

	// Show the page as soon as we know who you are (the persisted cache usually knows at once).
	const ready = $derived(
		!isRestoring.current && (me.data !== undefined || signedOut || onLogin || me.isError)
	);
	const unreachable = $derived(me.isError && !signedOut && !onLogin);

	const RUN: Record<string, () => unknown> = {
		palette: () => void (palette.open = !palette.open),
		undo: undo.last,
		help: () => (ui.shortcutsOpen = true)
	};

	function onkeydown(e: KeyboardEvent) {
		const command = commandFor(e, ['global']);
		if (!command || !signedIn) return;
		const worksWhileTyping = command === 'palette' && (e.metaKey || e.ctrlKey);
		if (worksWhileTyping ? e.defaultPrevented : ignoreKey(e)) return;
		if (RUN[command]() !== false) e.preventDefault();
	}
</script>

<svelte:window {onkeydown} />

<!-- Links load their page's code as soon as they are on screen (not on hover), so a first
     visit opens at once, also from a shortcut or the palette. -->
<div class="min-h-dvh" data-sveltekit-preload-code="eager">
	<NavigationProgress />
	{#if ready}
		{#if signedIn}
			<AppHeader />
			<OrgNote />
			<TabStatus />
			<CommandPalette />
			<ItemHoverCard />
			<AlertsPanel />
			<ShortcutsDialog />
		{/if}
		{#if unreachable}
			<div class="mx-auto max-w-4xl px-4 pt-3">
				<Notice tone="bad" title="Hush cannot reach its server">
					{me.error?.message}
					{#snippet actions()}
						<Button
							size="sm"
							variant="outline"
							disabled={me.isFetching}
							onclick={() => me.refetch()}>Try again</Button
						>
					{/snippet}
				</Notice>
			</div>
		{/if}
		{#if !unreachable || me.data}
			{@render children()}
		{/if}
	{:else}
		<div role="status" class="grid min-h-dvh animate-late place-items-center">
			<img src="/icon.svg" alt="Loading Hush" class="size-12 animate-pulse rounded-2xl" />
		</div>
	{/if}
</div>
