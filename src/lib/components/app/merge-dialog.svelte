<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import { Segmented } from '$lib/components/ui/segmented';
	import { MERGE_LABEL } from '$lib/shared/actions';
	import type { MergeMethod, PeekDTO } from '$lib/shared/types';
	import Notice from './notice.svelte';

	const SHORT_LABEL: Record<MergeMethod, string> = {
		SQUASH: 'Squash',
		MERGE: 'Merge commit',
		REBASE: 'Rebase'
	};

	let {
		open = $bindable(false),
		method = $bindable(),
		deleteBranch = $bindable(false),
		canDeleteBranch,
		p,
		notice,
		onconfirm
	}: {
		open?: boolean;
		method: MergeMethod;
		deleteBranch?: boolean;
		canDeleteBranch: boolean;
		p: PeekDTO;
		notice: string | null;
		onconfirm: () => void;
	} = $props();

	const methods = $derived(p.can.pr?.methods ?? []);
	const methodOptions = $derived(methods.map((m) => ({ value: m, label: SHORT_LABEL[m] })));
	let confirmButton = $state<HTMLButtonElement | null>(null);

	function confirm() {
		open = false;
		onconfirm();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="grid-cols-1 sm:max-w-md"
		onOpenAutoFocus={(e) => {
			e.preventDefault();
			confirmButton?.focus();
		}}
	>
		<Dialog.Header>
			<Dialog.Title>Merge {p.pr ? `into ${p.pr.base}` : 'this pull request'}?</Dialog.Title>
			<Dialog.Description>
				{p.title} <span class="whitespace-nowrap tabular-nums">#{p.number}</span>
			</Dialog.Description>
		</Dialog.Header>
		{#if methods.length > 1}
			<Segmented
				label="Merge method"
				options={methodOptions}
				value={method}
				grow
				onchange={(m) => (method = m)}
			/>
		{/if}
		{#if canDeleteBranch && p.pr}
			<label
				for="merge-delete-branch"
				class="flex cursor-pointer items-start gap-2 text-ui wrap-anywhere"
			>
				<Checkbox id="merge-delete-branch" class="mt-0.5" bind:checked={deleteBranch} />
				<span>Delete <span class="font-mono text-xs">{p.pr.head}</span> after the merge</span>
			</label>
		{/if}
		{#if notice}<Notice>{notice}</Notice>{/if}
		<div class="flex justify-end gap-2">
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button bind:ref={confirmButton} onclick={confirm}>{MERGE_LABEL[method]}</Button>
		</div>
	</Dialog.Content>
</Dialog.Root>
