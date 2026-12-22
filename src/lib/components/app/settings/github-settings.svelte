<script lang="ts">
	import { onMount } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { GITHUB_MARK } from '$lib/components/site/github-mark';
	import { keys, meQuery, orgsQuery, queryClient, signOut } from '$lib/queries';
	import { takeSearchParams } from '$lib/search-params';
	import { projectAccessOf } from '$lib/shared/projects';
	import { ago } from '$lib/time';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import DocsLink from '$lib/components/app/docs-link.svelte';
	import Face from '$lib/components/app/face.svelte';
	import Notice from '$lib/components/app/notice.svelte';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import LoadedRows from './loaded-rows.svelte';
	import SettingRow from './setting-row.svelte';
	import SettingsSection from './settings-section.svelte';

	const SIGN_IN_AGAIN = '/api/auth/github?use=app';
	const SHORTEST_TOKEN = 20;

	const me = createQuery(meQuery);
	const orgs = createQuery(orgsQuery);
	const custom = $derived(me.data?.tokenSource === 'own');

	let switchError = $state<string | null>(null);
	onMount(() => {
		switchError = takeSearchParams('token_error').token_error;
	});

	let editing = $state(false);
	let token = $state('');
	let saving = $state(false);

	async function useToken(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		const saved = await attempt(
			() => api.setToken(token.trim()),
			'Hush now uses your custom token'
		);
		saving = false;
		if (!saved) return;
		token = '';
		editing = false;
		for (const queryKey of [keys.me, keys.items, keys.teams])
			void queryClient.invalidateQueries({ queryKey });
	}
</script>

{#snippet github()}
	<svg viewBox="0 0 16 16" class="size-4 shrink-0" aria-hidden="true" fill="currentColor"
		><path d={GITHUB_MARK} /></svg
	>
{/snippet}

{#if me.data}
	{@const { login, name, avatarUrl, lastPollAt, lastPollError, scopes } = me.data}
	<SettingsSection
		id="token"
		title="GitHub access"
		description="Hush reads GitHub as you, and changes it only when you act."
	>
		{#if switchError || lastPollError}
			<div class="p-2">
				{#if switchError}
					<Notice tone="bad" title="Hush still uses your custom token">{switchError}</Notice>
				{:else}
					<Notice tone="bad" title="The last sync did not work">{lastPollError}</Notice>
				{/if}
			</div>
		{/if}

		<SettingRow
			label={name ?? login}
			description="@{login} · {lastPollAt ? `Synced ${ago(lastPollAt)}` : 'Not synced yet'}"
		>
			{#snippet media()}<Face src={avatarUrl} name={login} class="size-9" />{/snippet}
			<Button variant="outline" size="sm" onclick={signOut}>Sign out</Button>
		</SettingRow>

		<SettingRow
			label={custom ? 'Custom token' : 'GitHub sign-in'}
			description={custom
				? 'Hush uses the token that you added, not your sign-in.'
				: 'A custom token can reach an organization that has not approved Hush.'}
			open={editing}
		>
			{#snippet media()}
				<span class="grid size-9 place-items-center rounded-full bg-muted">
					{#if custom}<KeyRound class="size-4" />{:else}{@render github()}{/if}
				</span>
			{/snippet}
			{#if custom}
				<Button variant="ghost" size="sm" href={SIGN_IN_AGAIN} data-sveltekit-reload
					>Use GitHub sign-in</Button
				>
			{/if}
			<Button
				variant="outline"
				size="sm"
				aria-expanded={editing}
				onclick={() => (editing = !editing)}
				>{editing ? 'Cancel' : custom ? 'Replace' : 'Use a token'}</Button
			>
			{#snippet extra()}
				<form class="flex gap-2" onsubmit={useToken}>
					<Input
						type="password"
						autocomplete="off"
						spellcheck={false}
						placeholder="gho_… or ghp_…"
						aria-label="Custom token"
						bind:value={token}
						{@attach (input) => input.focus()}
					/>
					<Button type="submit" disabled={saving || token.trim().length < SHORTEST_TOKEN}
						>Save</Button
					>
				</form>
				<p class="mt-2 text-xs text-pretty text-muted-foreground">
					A token of @{login}, such as the one from <code>gh auth token</code>. Hush keeps it
					encrypted. <DocsLink page="github-access#custom-token">Which tokens work</DocsLink>
				</p>
			{/snippet}
		</SettingRow>

		{#if projectAccessOf(scopes) !== 'edit'}
			<SettingRow
				label="Project boards"
				description={custom
					? 'Your token cannot change them. Replace it with one that has the project scope.'
					: 'Your sign-in is older than project boards in Hush.'}
			>
				{#if !custom}
					<Button variant="outline" size="sm" href={SIGN_IN_AGAIN} data-sveltekit-reload
						>Sign in again</Button
					>
				{/if}
			</SettingRow>
		{/if}

		<LoadedRows query={orgs} what="your organizations">
			{#snippet children(access)}
				{#if access.available}
					<SettingRow label="Organizations">
						{#snippet description()}
							{access.orgs.join(', ') || 'Hush sees only your own repositories.'}
						{/snippet}
						<Button
							variant="outline"
							size="sm"
							href={access.approveUrl}
							target="_blank"
							rel="noreferrer">Request approval</Button
						>
					</SettingRow>
				{/if}
			{/snippet}
		</LoadedRows>

		{#snippet note()}
			GitHub hides an organization until its owners approve Hush. <DocsLink
				page="github-access#when-an-org-is-missing">When one is missing</DocsLink
			>
		{/snippet}
	</SettingsSection>
{/if}
