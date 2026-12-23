<script lang="ts">
	import { SETTINGS_ICONS } from '$lib/settings-icons';
	import { SETTINGS_PAGES, type SettingsPageId } from '$lib/shared/settings-schema';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	const pages = (Object.keys(SETTINGS_PAGES) as SettingsPageId[]).filter(
		(id) => !SETTINGS_PAGES[id].parent
	);
</script>

<nav
	aria-label="Settings"
	class="divide-y divide-hairline overflow-clip rounded-xl bg-panel shadow-raised"
>
	{#each pages as id (id)}
		{@const Icon = SETTINGS_ICONS[id]}
		<a
			href={SETTINGS_PAGES[id].href}
			class="flex items-center gap-3.5 px-4 py-3 outline-none hover:bg-foreground/3 focus-visible:bg-foreground/3 active:bg-foreground/5"
		>
			<Icon class="size-4.5 shrink-0 text-muted-foreground" />
			<span class="grid min-w-0 flex-1 gap-0.5">
				<span class="text-sm">{SETTINGS_PAGES[id].label}</span>
				<span class="truncate text-xs text-muted-foreground">{SETTINGS_PAGES[id].description}</span>
			</span>
			<ChevronRight class="size-3.5 shrink-0 text-muted-foreground" />
		</a>
	{/each}
</nav>
