<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { pullFilesQuery } from '$lib/queries';
	import { fileAnchor } from '$lib/shared/diff';
	import { FILES_TAB, itemPagePath } from '$lib/shared/item-page';
	import { counted } from '$lib/shared/text';
	import { Button } from '$lib/components/ui/button';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import FileDiff from '@lucide/svelte/icons/file-diff';
	import DiffStat from './diff-stat.svelte';
	import FilePath from './file-path.svelte';
	import StatusRow from './status-row.svelte';

	let {
		repo,
		number,
		head,
		changedFiles,
		additions,
		deletions,
		linked
	}: {
		repo: string;
		number: number;
		head: string;
		changedFiles: number;
		additions: number;
		deletions: number;
		linked: boolean;
	} = $props();

	let open = $state(false);
	const q = createQuery(() => ({
		...pullFilesQuery(repo, number, head, changedFiles),
		enabled: open
	}));
	const filesPath = $derived(`${itemPagePath(repo, number, 'pr')}/${FILES_TAB}`);
</script>

<StatusRow
	icon={FileDiff}
	tone="muted"
	title={counted(changedFiles, 'file')}
	bind:open
	controls={linked ? diffLink : undefined}
>
	{#snippet extra()}<DiffStat {additions} {deletions} class="text-xs" />{/snippet}
	<div class="grid grid-cols-1 px-1.5 pb-1.5">
		{#if q.isPending}
			<div class="grid animate-late gap-2 px-1.5 py-1">
				<Skeleton class="h-4 w-3/4" />
				<Skeleton class="h-4 w-2/3" />
			</div>
		{:else if q.isError}
			<p class="px-1.5 pb-1 text-muted-foreground">
				Hush cannot list the files: {q.error.message}
			</p>
		{:else}
			{#each q.data ?? [] as file (file.filename)}
				<a
					href="{filesPath}#{fileAnchor(file.filename)}"
					class="flex h-7 items-center justify-between gap-3 rounded-md px-1.5 outline-none hover:bg-muted focus-visible:bg-muted pointer-coarse:h-10"
				>
					<FilePath path={file.filename} />
					<DiffStat additions={file.additions} deletions={file.deletions} class="text-xs" />
				</a>
			{/each}
		{/if}
	</div>
</StatusRow>

{#snippet diffLink()}
	<Button size="xs" variant="ghost" class="touch-target relative" href={filesPath}
		>See the diff</Button
	>
{/snippet}
