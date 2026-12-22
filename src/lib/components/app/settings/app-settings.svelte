<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { attempt } from '$lib/attempt';
	import { mcpApi } from '$lib/mcp-api';
	import { keys, mcpGrantsQuery, queryClient } from '$lib/queries';
	import type { McpGrant } from '$lib/shared/mcp';
	import { ago, exactTime } from '$lib/time';
	import ConfirmButton from '$lib/components/app/confirm-button.svelte';
	import CopyButton from '$lib/components/app/copy-button.svelte';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import LoadedRows from './loaded-rows.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const grants = createQuery(mcpGrantsQuery);

	const viewsOf = (grant: McpGrant) => grant.views.map((view) => view.name).join(', ');
	const accessOf = (grant: McpGrant) =>
		grant.status === 'expired'
			? `Expired ${ago(grant.expiresAt)}`
			: `Reads ${viewsOf(grant) || 'no views'} · Until ${exactTime(grant.expiresAt)}`;

	async function revoke({ id, clientName }: McpGrant, csrfToken: string) {
		await attempt(
			() => mcpApi.revoke(id, csrfToken),
			`${clientName} can no longer read your views`
		);
		await queryClient.invalidateQueries({ queryKey: keys.mcpGrants });
	}
</script>

<SettingsSection
	id="apps"
	title="Connected apps"
	description="Assistants that read the views you choose. They cannot change anything."
>
	<LoadedRows query={grants} what="your apps">
		{#snippet children({ resource, grants, csrfToken })}
			<SettingRow label="Address of the MCP server" description={resource}>
				<CopyButton text={resource} label="Copy the address" />
			</SettingRow>
			{#each grants as grant (grant.id)}
				<SettingRow label={grant.clientName} description={accessOf(grant)}>
					<ConfirmButton
						label="Disconnect"
						question="Disconnect it?"
						onconfirm={() => revoke(grant, csrfToken)}
					/>
				</SettingRow>
			{/each}
		{/snippet}
	</LoadedRows>
	{#snippet note()}
		To change what an app reads, disconnect it and connect it again. <DocsLink page="agents"
			>Connect an assistant</DocsLink
		>
	{/snippet}
</SettingsSection>
