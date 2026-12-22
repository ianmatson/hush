<script lang="ts">
	import { RadioGroup } from 'bits-ui';
	import { toast } from 'svelte-sonner';
	import { createTabCounts } from '$lib/tab-counts.svelte';
	import {
		DEFAULT_PREFS,
		DOT_COLORS,
		ICON_MARKS,
		SOURCES,
		TITLE_COUNTS,
		faviconHref,
		loadPrefs,
		savePrefs,
		tabStatusOf,
		total,
		type Counts,
		type DotColor,
		type TabStatusPrefs
	} from '$lib/tab-status';
	import { undoable } from '$lib/undo.svelte';
	import X from '@lucide/svelte/icons/x';
	import ChipSet from './chip-set.svelte';
	import ResetButton from './reset-button.svelte';
	import SelectRow from './select-row.svelte';
	import SettingsSection from './settings-section.svelte';
	import SwitchRow from './switch-row.svelte';

	const EXAMPLE: Counts = { alerts: 2, unread: 5, prYou: 3, prTeam: 4, issueYou: 1 };

	let prefs = $state.raw(loadPrefs());
	const tabCounts = createTabCounts();
	const counts = $derived(tabCounts.current);
	const preview = $derived(tabStatusOf(total(counts, prefs.count) ? counts : EXAMPLE, prefs));
	const changed = $derived(JSON.stringify(prefs) !== JSON.stringify(DEFAULT_PREFS));

	function change(next: Partial<TabStatusPrefs>) {
		prefs = { ...prefs, ...next };
		savePrefs(prefs);
	}

	function reset() {
		const before = prefs;
		change(DEFAULT_PREFS);
		toast(
			'The browser tab has the default look',
			undoable(() => change(before))
		);
	}
</script>

<SettingsSection
	id="browser-tab"
	title="Browser tab"
	description="What waits for you, also when Hush is in the background. For this browser only."
>
	{#snippet action()}<ResetButton {changed} onreset={reset} />{/snippet}

	<div class="flex items-end justify-between gap-6 bg-muted/60 px-4 pt-4" aria-hidden="true">
		<div
			class="relative -mb-px flex h-9 w-60 min-w-0 items-center gap-2 rounded-t-lg bg-panel px-3 text-xs shadow-raised [clip-path:inset(-4px_-4px_0)]"
		>
			<img src={faviconHref(preview.dot, preview.dotCount)} alt="" class="size-4 shrink-0" />
			<span class="flex-1 truncate">{[preview.titlePrefix, 'Hush'].join(' ')}</span>
			<X class="size-3 shrink-0 text-muted-foreground" />
		</div>
		<div class="relative mb-3">
			<img src="/icon.svg" alt="" class="size-9 rounded-[9px]" />
			{#if preview.badge}
				<span
					class="absolute -top-1.5 -right-1.5 min-w-4.5 rounded-full bg-red-500 px-1 text-center text-2xs leading-4.5 font-semibold text-white tabular-nums"
					>{preview.badge}</span
				>
			{/if}
		</div>
	</div>

	<div class="px-4 py-3.5">
		<ChipSet
			label="What counts"
			options={SOURCES.map((source) => ({ ...source, detail: counts[source.id] || undefined }))}
			chosen={prefs.count}
			onchange={(count) => change({ count })}
		/>
	</div>

	<SelectRow
		label="In the title"
		value={prefs.title}
		options={TITLE_COUNTS}
		onchange={(title) => change({ title })}
	/>
	<SelectRow
		label="On the tab icon"
		value={prefs.icon}
		options={ICON_MARKS}
		open={prefs.icon !== 'off'}
		onchange={(icon) => change({ icon })}
	>
		<RadioGroup.Root
			aria-label="Color on the tab icon"
			orientation="horizontal"
			class="flex gap-3 px-0.5 pb-1 pointer-coarse:gap-4"
			value={prefs.color}
			onValueChange={(color) => change({ color: color as DotColor })}
		>
			{#each Object.entries(DOT_COLORS) as [name, color] (name)}
				<RadioGroup.Item
					value={name}
					aria-label={name}
					style="background: {color}"
					class="touch-target relative size-4 rounded-full ring-offset-2 ring-offset-panel outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=checked]:ring-2 data-[state=checked]:ring-foreground/70"
				/>
			{/each}
		</RadioGroup.Root>
	</SelectRow>
	<SwitchRow
		label="On the app icon"
		description="When Hush is on your Home Screen or in your dock."
		checked={prefs.badge}
		onsave={(badge) => change({ badge })}
	/>
</SettingsSection>
