<script lang="ts">
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { awaitsFirstRead, type ItemsResponse } from '$lib/model/present';
	import { itemsQuery, keys, meQuery, queryClient } from '$lib/queries';
	import { saveSettings } from '$lib/save-settings';
	import type { ItemView } from '$lib/shared/types';
	import { withFoundRows } from '$lib/shared/view-projection';
	import Dashboard from '$lib/components/app/dashboard.svelte';

	const me = createQuery(meQuery);
	const items = createQuery(itemsQuery);
	const views = $derived(me.data?.settings.views ?? []);
	const view = $derived(views.find((v) => v.id === page.params.view) ?? null);
	const answer = $derived(view && items.data && withSearchUntilRead(items.data, view));

	function withSearchUntilRead(read: ItemsResponse, { id, searches }: ItemView): ItemsResponse {
		if (searches.length > 1 || !awaitsFirstRead(read, id)) return read;
		const found = queryClient.getQueryData<ItemsResponse>(keys.searchItems(searches[0]));
		return found ? { ...read, rows: withFoundRows(read.rows, found.rows, id) } : read;
	}

	async function refresh() {
		const { lastError } = await api.sync();
		await queryClient.invalidateQueries({ queryKey: keys.items });
		if (lastError) throw new Error(lastError);
	}

	const change = (changed: ItemView, patch: Partial<ItemView>, message?: string) =>
		void saveSettings(
			{ views: views.map((v) => (v === changed ? { ...v, ...patch } : v)) },
			message
		);
</script>

<svelte:head><title>{view?.name ?? 'View'} · Hush</title></svelte:head>
{#if view}
	{#key view.id}
		<Dashboard
			{view}
			answer={answer ?? undefined}
			query={items}
			updatedAt={me.data?.lastPollAt ?? items.data?.evaluatedAt ?? null}
			problem={me.data?.lastPollError}
			onrefresh={refresh}
			onchange={(patch, message) => change(view, patch, message)}
		/>
	{/key}
{:else if me.data}
	<main data-page class="mx-auto max-w-4xl px-4 pt-10 text-center">
		<p class="font-medium">This view is gone.</p>
		<p class="mt-1 text-sm text-muted-foreground">
			<a class="text-link" href="/settings/views">Edit your views</a>, or open one in the top bar.
		</p>
	</main>
{/if}
