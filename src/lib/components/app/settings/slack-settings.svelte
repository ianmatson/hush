<script lang="ts">
	import { onMount } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { keys, queryClient, slackQuery } from '$lib/queries';
	import { greetReturnFromSlack } from '$lib/slack-return';
	import { Button } from '$lib/components/ui/button';
	import SlackLogo from '$lib/components/app/slack-logo.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const slack = createQuery(slackQuery);
	const mentions = $derived(slack.data?.mentions);

	async function turnOff() {
		await attempt(api.disconnectSlackMentions);
		await queryClient.invalidateQueries({ queryKey: keys.slack });
	}

	onMount(greetReturnFromSlack);
</script>

{#if mentions?.available}
	<SettingsSection
		id="slack"
		title="Slack messages"
		description="Hush can search the PostHog Slack as you."
	>
		<SettingRow
			label="Messages that link to an item"
			description={mentions.connected
				? 'The Slack logo on a pull request or issue lists them.'
				: 'See where a pull request or issue comes up.'}
		>
			{#snippet media()}<SlackLogo class="size-4.5" />{/snippet}
			{#if mentions.connected}
				<Button variant="ghost" size="sm" onclick={turnOff}>Turn off</Button>
			{:else}
				<Button variant="outline" size="sm" href="/api/slack/mentions/connect" data-sveltekit-reload
					>Turn on</Button
				>
			{/if}
		</SettingRow>
	</SettingsSection>
{/if}
