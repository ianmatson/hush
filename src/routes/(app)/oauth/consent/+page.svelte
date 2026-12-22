<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { attempt } from '$lib/attempt';
	import { mcpApi } from '$lib/mcp-api';
	import type { McpConsentDTO } from '$lib/shared/mcp';
	import { counted } from '$lib/shared/text';
	import { Button } from '$lib/components/ui/button';
	import CenteredPage from '$lib/components/app/centered-page.svelte';
	import SwitchRow from '$lib/components/app/settings/switch-row.svelte';

	const EXPIRED = 'This request expired. Connect the app again.';
	const WEB_PROTOCOLS = ['https:', 'http:'];

	let consent = $state.raw<McpConsentDTO | null>(null);
	let problem = $state('');
	let chosen = $state<string[]>([]);
	let deciding = $state<'allow' | 'deny' | null>(null);
	let expiry: ReturnType<typeof setTimeout> | undefined;

	function expire() {
		consent = null;
		problem = EXPIRED;
	}

	async function load() {
		problem = '';
		try {
			const id = page.url.searchParams.get('request');
			if (!id) throw new Error('This link is not complete. Connect the app again.');
			const answer = await mcpApi.consent(id);
			if (!URL.canParse(answer.client.redirectUri))
				throw new Error('The app sent a return address that does not work. Connect it again.');
			const timeLeft = answer.expiresAt - Date.now();
			if (timeLeft <= 0) return expire();
			consent = answer;
			expiry = setTimeout(expire, timeLeft);
		} catch (err) {
			problem = (err as Error).message;
		}
	}

	onMount(() => {
		void load();
		return () => clearTimeout(expiry);
	});

	const choose = (id: string, on: boolean) =>
		void (chosen = on ? [...chosen, id] : chosen.filter((other) => other !== id));

	async function decide({ requestId, csrfToken }: McpConsentDTO, decision: 'allow' | 'deny') {
		deciding = decision;
		const sent = await attempt(async () => {
			const { redirectTo } = await mcpApi.decide({
				requestId,
				csrfToken,
				viewIds: decision === 'allow' ? chosen : [],
				decision
			});
			const destination = new URL(redirectTo, location.origin);
			if (!WEB_PROTOCOLS.includes(destination.protocol))
				throw new Error('The app returned an address that does not work.');
			location.assign(destination.href);
		});
		if (!sent) deciding = null;
	}
</script>

<svelte:head
	><title>Connect an app · Hush</title><meta name="referrer" content="no-referrer" /></svelte:head
>

{#if consent}
	{@const { client, views, scope } = consent}
	<CenteredPage
		title="Let “{client.name}” read your views?"
		text="It can read the pull requests and issues of the views that you choose, also from private repositories. It cannot change anything."
	>
		<div class="mt-8 grid w-full grid-cols-1 gap-4 text-left">
			<div class="divide-y divide-hairline overflow-clip rounded-xl bg-panel shadow-raised">
				{#each views as { id, name, searches } (id)}
					<SwitchRow
						label={name}
						description={searches.join(' · ')}
						checked={chosen.includes(id)}
						disabled={deciding !== null}
						onsave={(on) => choose(id, on)}
					/>
				{:else}
					<p class="px-4 py-3 text-ui text-muted-foreground">
						You have no views. Add one in Hush, then connect the app again.
					</p>
				{/each}
			</div>
			<p class="text-xs text-pretty text-muted-foreground">
				The app chose its own name, and Hush did not check it. Allow it only if you started this.
				Hush then sends you to
				<strong class="font-medium break-all text-foreground"
					>{new URL(client.redirectUri).origin}</strong
				>.
			</p>
			<div class="grid grid-cols-2 gap-2">
				<Button
					variant="outline"
					class="h-10"
					disabled={deciding !== null}
					onclick={() => consent && decide(consent, 'deny')}
					>{deciding === 'deny' ? 'Declining…' : 'Do not allow'}</Button
				>
				<Button
					class="h-10"
					disabled={deciding !== null || !chosen.length}
					onclick={() => consent && decide(consent, 'allow')}
				>
					{#if deciding === 'allow'}Allowing…
					{:else if chosen.length}Allow {counted(chosen.length, 'view')}
					{:else}Choose a view{/if}
				</Button>
			</div>
			<dl
				class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-muted-foreground [&_dd]:font-mono [&_dd]:break-all"
			>
				<dt>Returns to</dt>
				<dd>{client.redirectUri}</dd>
				<dt>App ID</dt>
				<dd>{client.id}</dd>
				<dt>Access</dt>
				<dd>{scope}</dd>
			</dl>
		</div>
	</CenteredPage>
{:else if problem}
	<CenteredPage title="Hush cannot connect this app" text={problem}>
		<Button variant="outline" class="mt-6" onclick={load}>Try again</Button>
	</CenteredPage>
{/if}
