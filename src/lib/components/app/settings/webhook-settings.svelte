<script lang="ts">
	import { onMount } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { attempt } from '$lib/attempt';
	import { meQuery, webhooksQuery } from '$lib/queries';
	import { takeSearchParams } from '$lib/search-params';
	import type { WebhookAccount } from '$lib/shared/types';
	import { ago } from '$lib/time';
	import { refreshWebhooksAfterInstall } from '$lib/webhook-install';
	import { Button } from '$lib/components/ui/button';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import LoadedRows from './loaded-rows.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const SECTION_ID = 'webhooks';

	const webhooks = createQuery(webhooksQuery);
	const me = createQuery(meQuery);
	const lastWebhookAt = $derived(me.data?.lastWebhookAt);

	const STATE: Record<WebhookAccount['state'], string> = {
		installed: 'Updates at once',
		suspended: 'An owner suspended the app',
		missing: 'Updates every few minutes'
	};

	const detailOf = ({ state, selection }: WebhookAccount) =>
		selection === 'selected' ? `${STATE[state]}, for selected repositories` : STATE[state];

	async function greetReturnFromInstall() {
		if (!takeSearchParams('installed').installed) return;
		const refreshed = await attempt(
			refreshWebhooksAfterInstall,
			'The Hush GH app is installed. What you track there now updates at once.'
		);
		if (refreshed) document.getElementById(SECTION_ID)?.scrollIntoView({ block: 'start' });
	}

	onMount(() => void greetReturnFromInstall());
</script>

{#if webhooks.data?.available !== false}
	<SettingsSection
		id={SECTION_ID}
		title="Instant updates"
		description="With the Hush GH app, GitHub tells Hush about each change at once."
	>
		<LoadedRows query={webhooks} what="your accounts" likely={2}>
			{#snippet children(access)}
				{#each access.available ? access.accounts : [] as account (account.login)}
					{@const missing = account.state === 'missing'}
					<SettingRow
						label={account.kind === 'user' ? `${account.login} (you)` : account.login}
						description={detailOf(account)}
					>
						<Button
							variant={missing ? 'outline' : 'ghost'}
							size="sm"
							href={account.url}
							target="_blank"
							rel="noreferrer">{missing ? 'Install' : 'Manage'}</Button
						>
					</SettingRow>
				{/each}
			{/snippet}
		</LoadedRows>
		{#snippet note()}
			{#if lastWebhookAt}The last update came {ago(lastWebhookAt)}.{/if}
			If you are not an owner, GitHub asks one for you.
			<DocsLink page="github-access#instant-updates">How it works</DocsLink>
		{/snippet}
	</SettingsSection>
{/if}
