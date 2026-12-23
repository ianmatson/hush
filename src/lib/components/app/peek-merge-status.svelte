<script lang="ts">
	import { acting, sendAction } from '$lib/gh-act.svelte';
	import { canEditFields, itemFieldEditor } from '$lib/item-field-editor.svelte';
	import { shownFields } from '$lib/item-field-sync';
	import { FILES_TAB, itemPagePath } from '$lib/shared/item-page';
	import type { PeekDTO } from '$lib/shared/types';
	import { cn } from '$lib/utils';
	import { Button, buttonClass } from '$lib/components/ui/button';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import ItemFieldPicker from './item-field-picker.svelte';
	import MergeStatus from './merge-status.svelte';
	import PeekFiles from './peek-files.svelte';

	let { p, pr, page }: { p: PeekDTO; pr: NonNullable<PeekDTO['pr']>; page: boolean } = $props();

	const REQUEST = cn(buttonClass('ghost', 'icon-xs'), 'text-muted-foreground');

	const editor = itemFieldEditor(() => p, 'reviewers');
	const canRequest = $derived(p.state === 'open' && canEditFields(p));
</script>

<MergeStatus
	{p}
	{pr}
	requested={shownFields(p).pr?.requested}
	threadsHref="{itemPagePath(p.repo, p.number, 'pr')}/{FILES_TAB}"
	requestReview={canRequest ? requestReview : undefined}
	{approveRuns}
	files={pr.files ? files : undefined}
/>

{#snippet requestReview()}
	<ItemFieldPicker
		label="Reviewers"
		chosenHeading="Requested"
		tip="Request a review"
		options={editor.options}
		selected={editor.chosen}
		loading={editor.loading}
		error={editor.error}
		bind:search={editor.search}
		bind:open={editor.open}
		ontoggle={editor.toggle}
		triggerClass={REQUEST}
	>
		{#snippet trigger()}<UserPlus />{/snippet}
	</ItemFieldPicker>
{/snippet}

{#snippet approveRuns()}
	<Button
		size="xs"
		variant="outline"
		disabled={!!acting.id}
		onclick={() => sendAction(p, 'approve_runs')}
	>
		{#if acting.id === 'approve_runs'}<LoaderCircle class="animate-spin" />{/if}
		Approve and run
	</Button>
{/snippet}

{#snippet files()}
	<PeekFiles
		repo={p.repo}
		number={p.number}
		base={pr.base}
		head={p.can.pr?.headOid ?? ''}
		changedFiles={pr.files}
		additions={pr.additions}
		deletions={pr.deletions}
		linked={!page}
	/>
{/snippet}
