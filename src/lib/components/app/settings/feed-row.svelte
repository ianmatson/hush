<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { api } from '$lib/api';
	import { attempt } from '$lib/attempt';
	import { feedsQuery, keys, queryClient } from '$lib/queries';
	import type { FeedDTO } from '$lib/shared/types';
	import { ago } from '$lib/time';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import CopyButton from '$lib/components/app/copy-button.svelte';
	import SettingRow from './setting-row.svelte';

	let { feed: id, saved }: { feed: string; saved: boolean } = $props();

	const feeds = createQuery(feedsQuery);
	const feed = $derived(feeds.data?.find((f) => f.view === id));
	let address = $state<string | null>(null);

	const description = $derived(
		!saved
			? 'You can make one after you save.'
			: feed
				? `Made ${ago(feed.createdAt)}. Hush cannot show its address again.`
				: 'New items in a feed reader, or in any app that reads Atom.'
	);

	const remember = (next: FeedDTO[]) =>
		queryClient.setQueryData<FeedDTO[]>(keys.feeds, (all) => [
			...(all ?? []).filter((f) => f.view !== id),
			...next
		]);

	const make = () =>
		attempt(async () => {
			const { url, ...made } = await api.feedOn(id);
			address = url ?? null;
			remember([made]);
		});

	async function turnOff() {
		if (!(await attempt(() => api.feedOff(id)))) return;
		address = null;
		remember([]);
	}
</script>

<SettingRow label="Feed" {description} open={address !== null}>
	{#if feed}
		<Button variant="ghost" size="sm" onclick={turnOff}>Turn off</Button>
		<Button variant="outline" size="sm" onclick={make}>New address</Button>
	{:else}
		<Button variant="outline" size="sm" disabled={!saved || !feeds.data} onclick={make}
			>Make a feed</Button
		>
	{/if}
	{#snippet extra()}
		<div class="flex items-center gap-1">
			<Input
				readonly
				aria-label="Address of the feed"
				class="font-mono text-xs"
				value={address}
				onfocus={(e) => e.currentTarget.select()}
			/>
			<CopyButton text={address ?? ''} label="Copy the address" />
		</div>
		<p class="mt-2 text-xs text-pretty text-muted-foreground">
			Copy it now: Hush shows it only this once. Anyone who has it can read the feed.
		</p>
	{/snippet}
</SettingRow>
