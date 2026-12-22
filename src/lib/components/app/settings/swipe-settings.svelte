<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { DEFAULT_SWIPE, SWIPE_ACTIONS } from '$lib/shared/swipe';
	import SelectRow from './select-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const SIDES = [
		{ side: 'right', label: 'Swipe right' },
		{ side: 'left', label: 'Swipe left' }
	] as const;

	const me = createQuery(meQuery);
	const swipe = $derived((me.data?.settings.swipe ?? DEFAULT_SWIPE).dash);
</script>

<SettingsSection
	id="swipes"
	title="Swipes"
	description="On a touch screen. A short swipe shows the action, and a long one does it."
>
	{#each SIDES as { side, label } (side)}
		<SelectRow
			{label}
			value={swipe[side]}
			options={SWIPE_ACTIONS.dash}
			onchange={(action) => saveSettings({ swipe: { dash: { ...swipe, [side]: action } } })}
		/>
	{/each}
</SettingsSection>
