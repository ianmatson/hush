<script lang="ts">
	import { page } from '$app/state';
	import { SETTINGS_ICONS } from '$lib/settings-icons';
	import { SETTINGS_PAGES, type SettingsPageId } from '$lib/shared/settings-schema';
	import { SlidingPill } from '$lib/components/ui/sliding-pill';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';

	let { children } = $props();

	const INDEX = { label: 'Settings', href: '/settings' };
	const ids = Object.keys(SETTINGS_PAGES) as SettingsPageId[];
	const topIds = ids.filter((id) => !SETTINGS_PAGES[id].parent);

	const here = $derived(ids.find((id) => SETTINGS_PAGES[id].href === page.url.pathname));
	const current = $derived(here && SETTINGS_PAGES[here]);
	const parent = $derived(current?.parent && SETTINGS_PAGES[current.parent]);
	const chosen = $derived(current?.parent ?? here);
</script>

<svelte:head>
	<title>{current ? `${current.label} · Settings` : 'Settings'} · Hush</title>
</svelte:head>

<div
	data-page
	class="mx-auto max-w-(--page-max-w) px-4 pt-6 pb-28 md:grid md:grid-cols-[10rem_minmax(0,1fr)] md:gap-12 md:pt-10"
>
	<nav
		aria-label="Settings"
		class="relative isolate -ml-2.5 hidden flex-col gap-0.5 self-start md:sticky md:top-22 md:flex"
	>
		<SlidingPill target="[aria-current='page']" follow={chosen} class="-z-10 rounded-lg bg-muted" />
		{#each topIds as id (id)}
			{@const Icon = SETTINGS_ICONS[id]}
			<a
				href={SETTINGS_PAGES[id].href}
				aria-current={chosen === id ? 'page' : undefined}
				class="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-ui text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:text-foreground"
			>
				<Icon class="size-4" />{SETTINGS_PAGES[id].label}
			</a>
		{/each}
	</nav>
	<main class="min-w-0">
		{#if current}
			{@const back = parent ?? INDEX}
			<a
				href={back.href}
				class={[
					'touch-target relative mb-3 -ml-1 inline-flex items-center gap-0.5 rounded-md text-ui text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
					!parent && 'md:hidden'
				]}><ChevronLeft class="size-4" />{back.label}</a
			>
		{/if}
		<h1 class="text-xl font-semibold tracking-tight">{current?.label ?? INDEX.label}</h1>
		{#if current}<p class="mt-1 text-sm text-muted-foreground">{current.description}</p>{/if}
		<div class="mt-8 grid grid-cols-1 gap-10">{@render children()}</div>
	</main>
</div>
