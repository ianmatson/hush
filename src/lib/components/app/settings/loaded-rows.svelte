<script lang="ts" generics="Data">
	import type { Snippet } from 'svelte';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import RetryButton from '../retry-button.svelte';
	import SettingRow from './setting-row.svelte';

	let {
		query,
		what,
		likely = 1,
		children
	}: {
		query: {
			data: Data | undefined;
			error: Error | null;
			isFetching: boolean;
			refetch: () => unknown;
		};
		what: string;
		likely?: number;
		children: Snippet<[Data]>;
	} = $props();
</script>

{#if query.data !== undefined}
	{@render children(query.data)}
{:else if query.error}
	<SettingRow label="Could not load {what}" description={query.error.message}>
		<RetryButton {query} />
	</SettingRow>
{:else}
	<div role="status" aria-label="Loading {what}" class="animate-late divide-y divide-hairline">
		{#each { length: likely }, row}
			<div class="flex h-15.5 flex-col justify-center gap-2 px-4" data-row={row}>
				<Skeleton class="h-3.5 w-1/4" />
				<Skeleton class="h-3 w-2/5" />
			</div>
		{/each}
	</div>
{/if}
