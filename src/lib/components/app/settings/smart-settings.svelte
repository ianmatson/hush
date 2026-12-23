<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { meQuery } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import { counted } from '$lib/shared/text';
	import { SITE_URL } from '$lib/site';
	import { Button } from '$lib/components/ui/button';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';
	import SwitchRow from './switch-row.svelte';

	let { unsaved }: { unsaved: boolean } = $props();

	const me = createQuery(meQuery);
	const on = $derived(me.data?.settings.smartDecisions ?? false);
	const status = $derived.by(() => {
		if (on && me.data?.smartDecisionsPaused)
			return 'Paused until 00:00 UTC: your account used its tokens for today.';
		if (on && me.data?.smartDecisionsChecking)
			return 'Jev is reading your pull requests and issues now.';
		return 'It chooses a category when no rule does, and sees which comments need nothing from you.';
	});

	let asking = $state(false);

	async function askAgain() {
		asking = true;
		await attempt(
			api.reevaluateItems,
			({ items }) => `Jev reads ${counted(items, 'item')} again. Your lists update when it is done.`
		);
		asking = false;
	}
</script>

<SettingsSection
	id="smart-decisions"
	title="Smart decisions"
	description="Jev, a decision model, reads the titles, descriptions, and newest comments of what you track."
>
	<SwitchRow
		label="Let Jev decide"
		description={status}
		checked={on}
		onsave={(smartDecisions) => saveSettings({ smartDecisions })}
	/>
	{#if on}
		<SettingRow
			label="Ask Jev again"
			description={unsaved
				? 'Save your changes first.'
				: 'Jev reads an item again when it changes. This asks about all of them now.'}
		>
			<Button variant="outline" size="sm" disabled={asking || unsaved} onclick={askAgain}
				>Ask again</Button
			>
		</SettingRow>
	{/if}
	{#snippet note()}
		Hush sends these texts to TypeSafe. <a
			class="text-link"
			href="{SITE_URL}/privacy"
			target="_blank"
			rel="noreferrer">What it sends</a
		>
	{/snippet}
</SettingsSection>
