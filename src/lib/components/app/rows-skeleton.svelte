<script lang="ts">
	import { Skeleton } from '$lib/components/ui/skeleton';

	let { table = false }: { table?: boolean } = $props();

	const TITLE_WIDTHS = [62, 44, 70, 52, 38, 58];
</script>

<div aria-hidden="true">
	{#each TITLE_WIDTHS as width, k (k)}
		<div style:opacity={1 - k / TITLE_WIDTHS.length}>
			{#if table}
				<div class="flex h-9 items-center gap-2 px-2">
					<Skeleton class="size-5 shrink-0 rounded-full" />
					<Skeleton class="h-3" style="width: {width}%" />
					<Skeleton class="ml-auto h-3 w-8 shrink-0" />
				</div>
			{:else}
				<div class="flex items-start gap-3 p-2.5 sm:px-3">
					<Skeleton class="mt-0.5 size-8 shrink-0 rounded-full" />
					<div class="grid flex-1 gap-1">
						<div class="flex h-5 items-center">
							<Skeleton class="h-3.5" style="width: {width}%" />
							<Skeleton class="ml-auto h-3 w-8 shrink-0" />
						</div>
						<div class="flex h-5 items-center">
							<Skeleton class="h-3" style="width: {width / 1.6}%" />
						</div>
					</div>
				</div>
			{/if}
		</div>
	{/each}
</div>
